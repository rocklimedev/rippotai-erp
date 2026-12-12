import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import type { Transaction } from 'sequelize';

import { Document } from './models/document.model';
import { DocumentType } from './models/document-type.model';
import { DocumentRequirement } from './models/document-requirement.model';
import { DocumentVersion } from './models/document-version.model';
import { DocumentAttachment } from './models/document-attachment.model';

import { CreateDocumentDto } from './dto/create-document.dto';
import { UpdateDocumentDto } from './dto/update-document.dto';
import { CreateDocumentVersionDto } from './dto/create-document-version.dto';
import { CreateDocumentAttachmentDto } from './dto/create-document-attachment.dto';

import { CdnService } from '../cdn/cdn.service';
import {
  assertFileApprovalCurrent,
  fileApprovalRequestState,
  markFileApprovalChanged,
} from '../doc-flow/file-approval-request';
import { GateEngineService } from '../gates/gate-engine.service';
import { Project } from '../projects/models/projects.model';
import { ProjectLocation } from '../projects/models/project_locations.model';
import { validateProjectFloor } from '../projects/project-floor';
import { visibleDocumentTypeWhere } from '@/common/security/document-type-access';

const PRE_DESIGN_UPLOAD_TYPES = new Set([
  'PRE_PITCH_PROPOSAL',
  'PRE_BUSINESS_PROPOSAL',
  'PRE_CONCEPT_DESIGN_01',
]);

const DOCUMENT_INCLUDES = [
  { model: DocumentType },
  { model: DocumentRequirement },
  { model: DocumentVersion },
  { model: DocumentAttachment },
  { model: ProjectLocation, as: 'area', attributes: ['id', 'name'] },
];

@Injectable()
export class DocumentsService {
  constructor(
    @InjectModel(Document)
    private readonly documentModel: typeof Document,

    @InjectModel(DocumentVersion)
    private readonly versionModel: typeof DocumentVersion,

    @InjectModel(DocumentAttachment)
    private readonly attachmentModel: typeof DocumentAttachment,

    private readonly cdnService: CdnService,
    @InjectModel(DocumentType)
    private readonly documentTypeModel: typeof DocumentType,
    @InjectModel(DocumentRequirement)
    private readonly requirementModel: typeof DocumentRequirement,
    private readonly gateEngine: GateEngineService,
  ) {}

  // ============================================================
  // FIND DOCUMENTS
  // ============================================================

  /**
   * Get documents.
   *
   * Supports:
   *
   * findAll({})
   *
   * findAll({
   *   projectId: 'uuid'
   * })
   *
   * findAll({
   *   projectId: 'uuid',
   *   status: 'draft'
   * })
   */
  async findAll(filters: {
    projectId?: string;
    status?: string;
    category?: string;
    documentTypeId?: string;
    hiddenTypeIds?: string[];
  }): Promise<Document[]> {
    const where: Record<string, unknown> = visibleDocumentTypeWhere(
      filters.hiddenTypeIds ?? [],
    );

    // Only filter by project when supplied.
    if (filters.projectId) {
      where.projectId = filters.projectId;
    }

    if (filters.status) {
      where.status = filters.status;
    }

    if (filters.category) {
      where.category = filters.category;
    }

    if (filters.documentTypeId) {
      where.documentTypeId = filters.documentTypeId;
    }

    return this.documentModel.findAll({
      where,
      include: DOCUMENT_INCLUDES,
      order: [['createdAt', 'DESC']],
    });
  }

  // ============================================================
  // FIND ONE
  // ============================================================

  async findOne(id: string, transaction?: Transaction): Promise<Document> {
    const document = await this.documentModel.findByPk(id, {
      include: [
        ...DOCUMENT_INCLUDES,
        { model: Project, as: 'project', attributes: ['id', 'name'] },
      ],
      ...(transaction ? { transaction, lock: transaction.LOCK.UPDATE } : {}),
    });

    if (!document) {
      throw new NotFoundException(`Document ${id} not found`);
    }

    return document;
  }

  // ============================================================
  // CREATE
  // ============================================================

  async create(
    dto: CreateDocumentDto,
    file?: Express.Multer.File,
  ): Promise<Document> {
    if (dto.floorId) {
      if (!dto.projectId)
        throw new BadRequestException(
          'Choose a project before assigning an area',
        );
      await validateProjectFloor(dto.projectId, dto.floorId);
    }
    let fileFields: Partial<Document> = {};
    let requirement: DocumentRequirement | undefined;
    const documentType =
      file && dto.documentTypeId
        ? await this.documentTypeModel.findByPk(dto.documentTypeId)
        : null;
    if (file && dto.documentTypeId && !documentType) {
      throw new NotFoundException('Document type not found');
    }
    if (documentType && dto.projectId && dto.documentTypeId) {
      [requirement] = await this.requirementModel.findOrCreate({
        where: { projectId: dto.projectId, documentTypeId: dto.documentTypeId },
        defaults: {
          projectId: dto.projectId,
          documentTypeId: dto.documentTypeId,
          requirementType: documentType.requirementType,
        } as any,
      });
      if (dto.requirementId && dto.requirementId !== requirement.id) {
        throw new BadRequestException(
          'Requirement does not match the selected project and document type',
        );
      }
    }
    const startsInDraft =
      documentType && PRE_DESIGN_UPLOAD_TYPES.has(documentType.code);
    let status = startsInDraft ? 'draft' : dto.status;
    if (file && !status) {
      status =
        documentType && !documentType.requiresApproval
          ? 'approved'
          : 'submitted';
    }

    if (file) {
      const { filename, url } = await this.cdnService.uploadFile(file);

      fileFields = {
        filename: file.originalname,
        storageFilename: filename,
        url,
        mime: file.mimetype,
        size: file.size,
      };
    }

    const document = await this.documentModel.create({
      ...dto,
      ...fileFields,
      ...(status ? { status } : {}),
      ...(requirement ? { requirementId: requirement.id } : {}),
    } as any);
    if (requirement && (startsInDraft || document.status === 'approved')) {
      const isCompleted = document.status === 'approved';
      await requirement.update({
        isCompleted,
        completedAt: isCompleted ? new Date() : null,
      });
    }
    if (document.projectId)
      await this.gateEngine.invalidateReadinessCache(document.projectId);
    return document;
  }

  // ============================================================
  // UPDATE
  // ============================================================

  async update(id: string, dto: UpdateDocumentDto): Promise<Document> {
    const db = this.documentModel.sequelize!;
    await db.transaction(async (transaction) => {
      const document = await this.findOne(id, transaction);

      this.assertNotLocked(document);
      if (
        document.status === 'approved' &&
        dto.status !== undefined &&
        dto.status !== 'approved'
      ) {
        throw new ForbiddenException(
          'Upload a new version to change the status of an approved document',
        );
      }
      const floorId =
        dto.floorId === undefined ? document.floorId : dto.floorId;
      if (
        floorId &&
        (dto.floorId !== undefined || dto.projectId !== undefined)
      ) {
        const projectId =
          dto.projectId === undefined ? document.projectId : dto.projectId;
        if (!projectId)
          throw new BadRequestException(
            'Choose a project before assigning an area',
          );
        await validateProjectFloor(projectId, floorId);
      }

      const values = Object.fromEntries(
        Object.entries(dto).filter(([, value]) => value !== undefined),
      );
      document.set(values);
      const changes = document.changed();
      if (changes) {
        const decision = dto.status === 'approved' || dto.status === 'rejected';
        if (decision) {
          const submission = await fileApprovalRequestState(
            db,
            'document',
            id,
            transaction,
          );
          if (
            submission === 'resubmit' ||
            (submission && changes.some((field) => field !== 'status'))
          )
            throw new ConflictException(
              'Send the updated document for approval before recording a decision.',
            );
        }
        await document.save({ transaction });
        if (decision && changes.includes('status')) {
          await db.query(
            "DELETE FROM document_approval_requests WHERE entity_type = 'document' AND entity_id = :id",
            { replacements: { id }, transaction },
          );
        } else {
          await markFileApprovalChanged(db, 'document', id, transaction);
        }
      }
    });

    return this.findOne(id);
  }

  async approveUploaded(
    id: string,
    reviewerId?: string,
    existingTransaction?: Transaction,
  ): Promise<Document> {
    const approve = async (transaction: Transaction) => {
      const current = await this.findOne(id, transaction);
      await assertFileApprovalCurrent(
        this.documentModel.sequelize!,
        'document',
        id,
        transaction,
      );
      this.assertNotLocked(current);
      if (!current.storageFilename && !current.url) {
        throw new BadRequestException(
          'Upload a file before approving this document',
        );
      }
      if (current.status === 'archived') {
        throw new BadRequestException('Archived documents cannot be approved');
      }
      if (current.projectId && current.documentTypeId) {
        const latest = await this.documentModel.findOne({
          where: {
            projectId: current.projectId,
            documentTypeId: current.documentTypeId,
          },
          order: [
            ['created_at', 'DESC'],
            ['id', 'DESC'],
          ],
          transaction,
        });
        if (latest?.id !== current.id)
          throw new BadRequestException('Approve the latest uploaded document');
      }
      const currentVersion = current.versions?.find(
        (version) => version.storageFilename === current.storageFilename,
      );
      if (currentVersion)
        await currentVersion.update({ status: 'approved' }, { transaction });
      else if (current.storageFilename)
        await this.recordCurrentVersion(current, 'approved', transaction);
      await current.update({ status: 'approved' }, { transaction });
      if (reviewerId) {
        const version = /^v?(\d+)$/i.exec(current.version ?? '')?.[1];
        await this.documentModel.sequelize!.query(
          `INSERT INTO document_reviews (id, entity_type, entity_id, project_id, action, version, user_id, created_at)
           VALUES (UUID(), 'document', :id, :projectId, 'approve', :version, :reviewerId, NOW())`,
          {
            replacements: {
              id,
              projectId: current.projectId ?? null,
              version: version == null ? null : Number(version),
              reviewerId,
            },
            transaction,
          },
        );
        await this.documentModel.sequelize!.query(
          "DELETE FROM document_approval_requests WHERE entity_type = 'document' AND entity_id = :id",
          { replacements: { id }, transaction },
        );
      }
      if (current.requirementId) {
        const requirement = await this.requirementModel.findByPk(
          current.requirementId,
          { transaction },
        );
        await requirement?.update(
          { isCompleted: true, completedAt: new Date() },
          { transaction },
        );
      }
      return current;
    };
    const document = existingTransaction
      ? await approve(existingTransaction)
      : await this.documentModel.sequelize!.transaction(approve);
    if (document.projectId) {
      const invalidate = () =>
        this.gateEngine.invalidateReadinessCache(document.projectId!);
      if (existingTransaction) existingTransaction.afterCommit(invalidate);
      else await invalidate();
    }
    return document;
  }

  // ============================================================
  // REPLACE FILE
  // ============================================================

  async replaceFile(
    id: string,
    file: Express.Multer.File,
    uploader: Pick<
      CreateDocumentVersionDto,
      'uploadedBy' | 'uploadedByName'
    > = {},
  ): Promise<Document> {
    await this.saveVersion(id, uploader, file, true);
    return this.findOne(id);
  }

  // ============================================================
  // LOCK
  // ============================================================

  async lock(id: string, userId: string): Promise<Document> {
    const document = await this.findOne(id);

    if (document.isLocked && document.lockedBy !== userId) {
      throw new ForbiddenException(
        'Document is already locked by another user',
      );
    }

    return document.update({
      isLocked: true,
      lockedBy: userId,
      lockedAt: new Date(),
    });
  }

  // ============================================================
  // UNLOCK
  // ============================================================

  async unlock(id: string, userId: string): Promise<Document> {
    const document = await this.findOne(id);

    if (document.isLocked && document.lockedBy !== userId) {
      throw new ForbiddenException('Document is locked by another user');
    }

    return document.update({
      isLocked: false,
      lockedBy: null,
      lockedAt: null,
    });
  }

  // ============================================================
  // DELETE
  // ============================================================

  async remove(id: string): Promise<void> {
    const storageFilenames = await this.documentModel.sequelize!.transaction(
      async (transaction) => {
        const document = await this.findOne(id, transaction);
        this.assertNotLocked(document);
        if (
          document.status === 'approved' ||
          document.versions.some((version) => version.status === 'approved')
        ) {
          throw new ForbiddenException(
            'Approved documents and their versions cannot be deleted',
          );
        }

        const filenames = [
          document.storageFilename,
          ...document.versions.map((version) => version.storageFilename),
          ...document.attachments.map(
            (attachment) => attachment.storageFilename,
          ),
        ].filter((name): name is string => Boolean(name));
        await document.destroy({ transaction });
        return filenames;
      },
    );

    await Promise.all(
      storageFilenames.map((name) => this.cdnService.deleteFile(name)),
    );
  }

  // ============================================================
  // VERSIONS
  // ============================================================

  async addVersion(
    documentId: string,
    dto: CreateDocumentVersionDto,
    file: Express.Multer.File,
  ): Promise<DocumentVersion> {
    return this.saveVersion(documentId, dto, file, false);
  }

  private async saveVersion(
    documentId: string,
    dto: CreateDocumentVersionDto,
    file: Express.Multer.File,
    replacing: boolean,
  ): Promise<DocumentVersion> {
    if (!file) {
      throw new BadRequestException('A file is required to create a version');
    }

    this.assertNotLocked(await this.findOne(documentId));
    const { filename, url } = await this.cdnService.uploadFile(file);
    const fileFields = {
      filename: file.originalname,
      storageFilename: filename,
      url,
      mime: file.mimetype,
      size: file.size,
    };
    let saved: { version: DocumentVersion; projectId: string | null };
    try {
      saved = await this.documentModel.sequelize!.transaction(
        async (transaction) => {
          const document = await this.findOne(documentId, transaction);
          this.assertNotLocked(document);
          const submission = await fileApprovalRequestState(
            this.documentModel.sequelize!,
            'document',
            documentId,
            transaction,
          );
          if (
            submission &&
            (dto.status === 'approved' || dto.status === 'rejected')
          )
            throw new ConflictException(
              'Send the new version for approval before recording a decision.',
            );
          if (
            document.storageFilename &&
            !document.versions?.some(
              (version) => version.storageFilename === document.storageFilename,
            )
          )
            await this.recordCurrentVersion(
              document,
              document.status,
              transaction,
            );

          const type = document.documentType;
          const replacementStatus =
            type && !type.requiresApproval && !submission
              ? 'approved'
              : 'submitted';
          const status =
            type && PRE_DESIGN_UPLOAD_TYPES.has(type.code)
              ? 'draft'
              : (dto.status ?? (replacing ? replacementStatus : 'draft'));
          const versionLabel =
            dto.version ?? this.computeNextVersionLabel(document);
          const version = await this.versionModel.create(
            {
              documentId,
              version: versionLabel,
              ...fileFields,
              status,
              remarks: dto.remarks,
              uploadedBy: dto.uploadedBy,
              uploadedByName: dto.uploadedByName,
            } as any,
            { transaction },
          );
          await document.update(
            { ...fileFields, version: versionLabel, status },
            { transaction },
          );
          await markFileApprovalChanged(
            this.documentModel.sequelize!,
            'document',
            documentId,
            transaction,
          );
          if (document.requirementId) {
            const requirement = await this.requirementModel.findByPk(
              document.requirementId,
              { transaction },
            );
            await requirement?.update(
              {
                isCompleted: status === 'approved',
                completedAt: status === 'approved' ? new Date() : null,
              },
              { transaction },
            );
          }
          return { version, projectId: document.projectId };
        },
      );
    } catch (error) {
      await this.cdnService.deleteFile(filename).catch(() => undefined);
      throw error;
    }
    if (saved.projectId)
      await this.gateEngine.invalidateReadinessCache(saved.projectId);
    return saved.version;
  }

  async listVersions(documentId: string): Promise<DocumentVersion[]> {
    await this.findOne(documentId);

    return this.versionModel.findAll({
      where: { documentId },
      order: [['created_at', 'DESC']],
    });
  }

  async removeVersion(documentId: string, versionId: string): Promise<void> {
    const storageFilename = await this.documentModel.sequelize!.transaction(
      async (transaction) => {
        const document = await this.findOne(documentId, transaction);
        this.assertNotLocked(document);
        const version = document.versions.find((row) => row.id === versionId);
        if (!version) {
          throw new NotFoundException(
            `Version ${versionId} not found for document ${documentId}`,
          );
        }
        if (version.status === 'approved') {
          throw new ForbiddenException(
            'Approved document versions cannot be deleted',
          );
        }
        if (
          version.storageFilename &&
          version.storageFilename === document.storageFilename
        ) {
          throw new BadRequestException(
            'The current document version cannot be deleted',
          );
        }

        await version.destroy({ transaction });
        return version.storageFilename;
      },
    );

    if (storageFilename) {
      await this.cdnService.deleteFile(storageFilename);
    }
  }

  // ============================================================
  // ATTACHMENTS
  // ============================================================

  async addAttachment(
    documentId: string,
    dto: CreateDocumentAttachmentDto,
    file: Express.Multer.File,
  ): Promise<DocumentAttachment> {
    if (!file) {
      throw new BadRequestException('A file is required for an attachment');
    }

    await this.findOne(documentId);

    const { filename, url } = await this.cdnService.uploadFile(file);
    const db = this.documentModel.sequelize!;
    try {
      return await db.transaction(async (transaction) => {
        await this.findOne(documentId, transaction);
        const attachment = await this.attachmentModel.create(
          {
            documentId,
            filename: file.originalname,
            storageFilename: filename,
            url,
            mime: file.mimetype,
            size: file.size,
            remark: dto.remark,
          } as any,
          { transaction },
        );
        await markFileApprovalChanged(db, 'document', documentId, transaction);
        return attachment;
      });
    } catch (error) {
      await this.cdnService.deleteFile(filename).catch(() => undefined);
      throw error;
    }
  }

  async listAttachments(documentId: string): Promise<DocumentAttachment[]> {
    await this.findOne(documentId);

    return this.attachmentModel.findAll({
      where: { documentId },
      order: [['created_at', 'DESC']],
    });
  }

  async removeAttachment(
    documentId: string,
    attachmentId: string,
  ): Promise<void> {
    const db = this.documentModel.sequelize!;
    const storageFilename = await db.transaction(async (transaction) => {
      await this.findOne(documentId, transaction);
      const attachment = await this.attachmentModel.findOne({
        where: { id: attachmentId, documentId },
        transaction,
      });
      if (!attachment) {
        throw new NotFoundException(
          `Attachment ${attachmentId} not found for document ${documentId}`,
        );
      }
      await attachment.destroy({ transaction });
      await markFileApprovalChanged(db, 'document', documentId, transaction);
      return attachment.storageFilename;
    });

    if (storageFilename) {
      await this.cdnService.deleteFile(storageFilename);
    }
  }

  // ============================================================
  // DOWNLOAD
  // ============================================================

  async downloadFile(storageFilename: string): Promise<Buffer> {
    return this.cdnService.downloadFile(storageFilename);
  }

  async streamFile(
    storageFilename: string,
    destination: import('stream').Writable,
  ) {
    return this.cdnService.streamFile(storageFilename, destination);
  }

  // ============================================================
  // HELPERS
  // ============================================================

  private assertNotLocked(document: Document): void {
    if (document.isLocked) {
      throw new ForbiddenException('Document is locked and cannot be modified');
    }
  }

  private async recordCurrentVersion(
    document: Document,
    status: Document['status'],
    transaction: Transaction,
  ) {
    await this.versionModel.create(
      {
        documentId: document.id,
        version: document.version ?? 'V1',
        filename: document.filename,
        storageFilename: document.storageFilename,
        url: document.url,
        mime: document.mime,
        size: document.size,
        status,
        remarks: document.remarks,
        uploadedBy: document.uploadedBy,
        uploadedByName: document.uploadedByName,
        created_at: document.createdAt,
      } as any,
      { transaction },
    );
  }

  private computeNextVersionLabel(document: Document): string {
    const current =
      document.version ?? (document.storageFilename ? 'V1' : 'V0');

    const match = /^V(\d+)$/i.exec(current);

    if (!match) {
      return 'V1';
    }

    const next = parseInt(match[1], 10) + 1;

    return `V${next}`;
  }
}
