import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Inject,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, QueryTypes, Transaction, UniqueConstraintError } from 'sequelize';
import { NotificationType } from '@/common/enums';
import { NotificationsService } from '../engagement/notifications.service';
import type { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import { assertDocumentTypeAccess } from '@/common/security/document-type-access';
import { open } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { Drawing } from './models/drawing.model';
import { DrawingRevision } from './models/drawing-revision.model';
import { DocumentType } from '../documents/models/document-type.model';
import { DocumentRequirement } from '../documents/models/document-requirement.model';
import { CreateDrawingDto } from './dto/create-drawing.dto';
import { UpdateDrawingDto } from './dto/update-drawing.dto';
import { CreateDrawingRevisionDto } from './dto/create-drawing-revision.dto';
import { CdnService } from '../cdn/cdn.service';
import {
  assertFileApprovalCurrent,
  markFileApprovalChanged,
} from '../doc-flow/file-approval-request';
import { GateEngineService } from '../gates/gate-engine.service';
import { projectDownloadName } from '@/common/download-name';
import { validateProjectFloor } from '../projects/project-floor';
import { ProjectLocation } from '../projects/models/project_locations.model';

import { buildDocketPdf, docketEntries } from './drawing-docket';

function originalDrawingFilename(name: string): string {
  // Multer decodes unlabelled multipart filename bytes as Latin-1.
  if (!/^[\x00-\xff]*$/.test(name)) return name;
  const bytes = Buffer.from(name, 'latin1');
  const decoded = bytes.toString('utf8');
  return Buffer.from(decoded, 'utf8').equals(bytes) ? decoded : name;
}

const DRAWING_INCLUDES = [
  { model: DocumentType },
  { model: DocumentRequirement },
  { model: DrawingRevision },
  { model: ProjectLocation, as: 'area', attributes: ['id', 'name'] },
];

@Injectable()
export class DrawingsService {
  @Inject(NotificationsService)
  private readonly notifications: NotificationsService;

  constructor(
    @InjectModel(Drawing)
    private readonly drawingModel: typeof Drawing,
    @InjectModel(DrawingRevision)
    private readonly revisionModel: typeof DrawingRevision,
    private readonly cdnService: CdnService,
    @InjectModel(DocumentType)
    private readonly documentTypeModel: typeof DocumentType,
    @InjectModel(DocumentRequirement)
    private readonly requirementModel: typeof DocumentRequirement,
    private readonly gateEngine: GateEngineService,
  ) {}

  async create(dto: CreateDrawingDto): Promise<Drawing> {
    if (dto.floorId) await validateProjectFloor(dto.projectId, dto.floorId);
    let requirementId = dto.requirementId;
    if (dto.documentTypeId) {
      const type = await this.documentTypeModel.findByPk(dto.documentTypeId);
      if (!type) throw new NotFoundException('Drawing document type not found');
      if (type.targetType !== 'DRAWING') {
        throw new BadRequestException('Select a drawing checklist type');
      }
      const [requirement] = await this.requirementModel.findOrCreate({
        where: { projectId: dto.projectId, documentTypeId: dto.documentTypeId },
        defaults: {
          projectId: dto.projectId,
          documentTypeId: dto.documentTypeId,
          requirementType: type.requirementType,
        } as any,
      });
      if (requirementId && requirementId !== requirement.id) {
        throw new BadRequestException(
          'Requirement does not match the selected project and drawing type',
        );
      }
      requirementId = requirement.id;
    }
    try {
      return await this.drawingModel.create({
        ...dto,
        requirementId,
        status: 'Draft',
        approvedBy: null,
      } as any);
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        throw new ConflictException(
          `Drawing number "${dto.drawingNumber}" already exists on this project`,
        );
      }
      throw error;
    }
  }

  async findAll(
    projectId: string | undefined,
    filters: { discipline?: string; status?: string; phaseCode?: string },
  ): Promise<Drawing[]> {
    const where: Record<string, unknown> = {};

    if (projectId) where.projectId = projectId;
    if (filters.discipline) where.discipline = filters.discipline;
    if (filters.status) where.status = filters.status;
    if (filters.phaseCode) where.phaseCode = filters.phaseCode;

    return this.drawingModel.findAll({
      where,
      include: DRAWING_INCLUDES,
      order: [
        ['sequence', 'ASC'],
        ['created_at', 'DESC'],
      ],
    });
  }

  async findOne(id: string, transaction?: Transaction): Promise<Drawing> {
    const drawing = await this.drawingModel.findByPk(id, {
      include: DRAWING_INCLUDES,
      ...(transaction ? { transaction, lock: transaction.LOCK.UPDATE } : {}),
    });

    if (!drawing) {
      throw new NotFoundException(`Drawing ${id} not found`);
    }

    return drawing;
  }

  async redlines(id: string, revisionId: string, user: CurrentUserPayload) {
    const drawing = await this.findOne(id);
    assertDocumentTypeAccess(user, drawing.documentTypeId, 'read');
    if (!drawing.revisions.some((r) => r.id === revisionId))
      throw new NotFoundException('Drawing revision not found');
    const rows = await this.drawingModel.sequelize!.query<{
      strokes: string | object[];
    }>(
      'SELECT strokes FROM drawing_redlines WHERE revision_id = :revisionId ORDER BY created_at, id',
      { replacements: { revisionId }, type: QueryTypes.SELECT },
    );
    return rows.flatMap(({ strokes }) =>
      typeof strokes === 'string' ? JSON.parse(strokes) : strokes,
    );
  }

  async saveRedlines(
    id: string,
    revisionId: string,
    user: Pick<CurrentUserPayload, 'id' | 'document_type_access'>,
    strokes: unknown,
  ) {
    if (!Array.isArray(strokes) || !strokes.length || strokes.length > 500)
      throw new BadRequestException('Save between 1 and 500 redlines.');
    const marks = strokes.map((stroke) => {
      const { page, points } = stroke ?? {};
      if (
        !Number.isSafeInteger(page) ||
        page < 1 ||
        typeof points !== 'string' ||
        points.length > 12100 ||
        !/^(?:1000|\d{1,3}),(?:1000|\d{1,3})(?: (?:1000|\d{1,3}),(?:1000|\d{1,3}))+$/.test(
          points,
        )
      )
        throw new BadRequestException('Invalid redline coordinates.');
      return { page, points };
    });
    return this.drawingModel.sequelize!.transaction(async (transaction) => {
      const drawing = await this.findOne(id, transaction);
      assertDocumentTypeAccess(user, drawing.documentTypeId, 'read');
      const latest = await this.revisionModel.findOne({
        where: { drawingId: id },
        order: [
          ['created_at', 'DESC'],
          ['id', 'DESC'],
        ],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (
        !latest ||
        latest.id !== revisionId ||
        drawing.status === 'Superseded'
      )
        throw new ConflictException(
          'Open the current drawing revision before saving redlines.',
        );
      await this.drawingModel.sequelize!.query(
        'INSERT INTO drawing_redlines (id, revision_id, reviewer_id, strokes) VALUES (:markId, :revisionId, :reviewer, :strokes)',
        {
          replacements: {
            markId: randomUUID(),
            revisionId,
            reviewer: user.id,
            strokes: JSON.stringify(marks),
          },
          transaction,
        },
      );
      return { revisionId };
    });
  }

  async update(id: string, dto: UpdateDrawingDto): Promise<Drawing> {
    const { revisionIssueDate, ...details } = dto;
    if (revisionIssueDate) {
      return this.drawingModel.sequelize!.transaction(async (transaction) => {
        const drawing = await this.findOne(id, transaction);
        const latest = await this.revisionModel.findOne({
          where: { drawingId: id },
          order: [
            ['created_at', 'DESC'],
            ['id', 'DESC'],
          ],
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (latest?.id !== revisionIssueDate.revisionId) {
          throw new ConflictException(
            'This drawing has a newer revision. Reopen Edit to change its issue date.',
          );
        }
        await this.updateDrawingDetails(drawing, details, transaction);
        if (latest.issueDate !== revisionIssueDate.issueDate) {
          await latest.update(
            { issueDate: revisionIssueDate.issueDate },
            { transaction },
          );
          await markFileApprovalChanged(
            this.drawingModel.sequelize!,
            'drawing',
            id,
            transaction,
          );
        }
        return this.findOne(id, transaction);
      });
    }

    return this.drawingModel.sequelize!.transaction(async (transaction) => {
      const drawing = await this.findOne(id, transaction);
      return this.updateDrawingDetails(drawing, details, transaction);
    });
  }

  private async updateDrawingDetails(
    drawing: Drawing,
    dto: Omit<UpdateDrawingDto, 'revisionIssueDate'>,
    transaction: Transaction,
  ): Promise<Drawing> {
    const floorId = dto.floorId === undefined ? drawing.floorId : dto.floorId;
    if (floorId && (dto.floorId !== undefined || dto.projectId !== undefined)) {
      await validateProjectFloor(dto.projectId ?? drawing.projectId, floorId);
    }

    try {
      const db = this.drawingModel.sequelize!;
      const values = Object.fromEntries(
        Object.entries(dto).filter(([, value]) => value !== undefined),
      );
      drawing.set(values);
      if (drawing.changed()) {
        await drawing.save({ transaction });
        await markFileApprovalChanged(db, 'drawing', drawing.id, transaction);
      }
      return drawing;
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        throw new ConflictException(
          `Drawing number "${dto.drawingNumber}" already exists on this project`,
        );
      }
      throw error;
    }
  }

  async approveUploaded(
    id: string,
    approvedBy: string,
    expectedRevisionId?: string,
  ): Promise<Drawing> {
    return this.drawingModel.sequelize!.transaction(async (transaction) => {
      const { drawing, revision } = await this.recordReviewDecision(
        id,
        approvedBy,
        'approve',
        transaction,
        expectedRevisionId,
      );
      const version = /^v?(\d+)$/i.exec(revision.revision)?.[1];
      await this.drawingModel.sequelize!.query(
        `INSERT INTO document_reviews (id, entity_type, entity_id, project_id, action, version, user_id, created_at)
         VALUES (:reviewId, 'drawing', :id, :projectId, 'approve', :version, :approvedBy, NOW())`,
        {
          replacements: {
            reviewId: randomUUID(),
            id,
            projectId: drawing.projectId,
            version: version == null ? null : Number(version),
            approvedBy,
          },
          transaction,
        },
      );
      await this.drawingModel.sequelize!.query(
        "DELETE FROM document_approval_requests WHERE entity_type = 'drawing' AND entity_id = :id",
        { replacements: { id }, transaction },
      );
      return drawing;
    });
  }

  async recordReviewDecision(
    id: string,
    actorId: string,
    action: 'approve' | 'revise' | 'reject' | 'archive',
    transaction: Transaction,
    expectedRevisionId?: string,
    comment?: string,
  ) {
    const drawing = await this.findOne(id, transaction);
    await assertFileApprovalCurrent(
      this.drawingModel.sequelize!,
      'drawing',
      id,
      transaction,
    );
    if (drawing.status === 'Superseded')
      throw new BadRequestException('Superseded drawings cannot be reviewed');
    const revision = await this.revisionModel.findOne({
      where: { drawingId: id },
      order: [
        ['created_at', 'DESC'],
        ['id', 'DESC'],
      ],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!revision || (!revision.storageFilename && !revision.url)) {
      throw new BadRequestException(
        'Upload a revision file before reviewing this drawing',
      );
    }
    if (expectedRevisionId && revision.id !== expectedRevisionId) {
      throw new ConflictException(
        'A newer drawing revision is available. Open it before reviewing.',
      );
    }
    const status =
      action === 'approve' && revision.status === 'For Construction'
        ? 'For Construction'
        : (
            {
              approve: 'Approved',
              revise: 'Draft',
              reject: 'Rejected',
              archive: 'Superseded',
            } as const
          )[action];
    await revision.update({ status }, { transaction });
    await drawing.update(
      { status, approvedBy: action === 'approve' ? actorId : null },
      { transaction },
    );
    const loadedRevision = drawing.revisions.find(
      (item) => item.id === revision.id,
    );
    if (loadedRevision) loadedRevision.status = status;

    if (drawing.requirementId && drawing.documentTypeId) {
      const sheets = await this.drawingModel.findAll({
        where: {
          projectId: drawing.projectId,
          documentTypeId: drawing.documentTypeId,
        },
        attributes: ['status'],
        transaction,
      });
      const current = sheets.filter((sheet) => sheet.status !== 'Superseded');
      const completed =
        current.length > 0 &&
        current.every(
          (sheet) =>
            sheet.status === 'Approved' || sheet.status === 'For Construction',
        );
      const requirement = await this.requirementModel.findByPk(
        drawing.requirementId,
        { transaction },
      );
      await requirement?.update(
        { isCompleted: completed, completedAt: completed ? new Date() : null },
        { transaction },
      );
    }
    transaction.afterCommit(() =>
      this.gateEngine.invalidateReadinessCache(drawing.projectId),
    );
    if (action !== 'archive') {
      const recipients = new Set([revision.uploadedBy, drawing.drawnBy]);
      const decision = {
        approve: 'Approved',
        revise: 'Changes requested',
        reject: 'Rejected',
      }[action];
      const messages = [...recipients]
        .filter((id): id is string => !!id && id !== actorId)
        .map((user_id) => ({
          user_id,
          type: NotificationType.SYSTEM,
          entity_type: 'drawing',
          entity_id: drawing.id,
          title: `Drawing · ${decision}`,
          message: `${drawing.drawingNumber} — ${drawing.title} (${revision.revision}): ${decision}.${comment ? ' ' + comment.slice(0, 400) : ''}`,
        }));
      if (messages.length)
        transaction.afterCommit(async () => {
          try {
            await this.notifications.createMany(messages);
          } catch (error) {
            Logger.warn(
              `Review notification failed for drawing ${drawing.id}: ${error}`,
              DrawingsService.name,
            );
          }
        });
    }
    return { drawing, revision };
  }

  async issueForConstruction(id: string, revisionId: string) {
    return this.drawingModel.sequelize!.transaction(async (transaction) => {
      const drawing = await this.findOne(id, transaction);
      if (
        (drawing.documentType?.phaseCode || drawing.phaseCode) !== '07_WORKING'
      ) {
        throw new BadRequestException(
          'Only working drawings can be issued For Construction',
        );
      }
      const latest = await this.revisionModel.findOne({
        where: { drawingId: id },
        order: [
          ['created_at', 'DESC'],
          ['id', 'DESC'],
        ],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (latest?.id !== revisionId)
        throw new ConflictException(
          'Open the latest revision before issuing it',
        );
      if (
        drawing.status === 'For Construction' &&
        latest.status === 'For Construction'
      )
        return drawing;
      if (
        drawing.status !== 'Approved' ||
        latest.status !== 'Approved' ||
        (!latest.storageFilename && !latest.url)
      ) {
        throw new BadRequestException(
          'Approve this revision before issuing it For Construction',
        );
      }
      await this.revisionModel.update(
        { status: 'Superseded' },
        { where: { drawingId: id, status: 'For Construction' }, transaction },
      );
      await latest.update({ status: 'For Construction' }, { transaction });
      await drawing.update({ status: 'For Construction' }, { transaction });
      transaction.afterCommit(() =>
        this.gateEngine.invalidateReadinessCache(drawing.projectId),
      );
      return drawing;
    });
  }

  async remove(id: string): Promise<void> {
    const storageFilenames = await this.drawingModel.sequelize!.transaction(
      async (transaction) => {
        const drawing = await this.findOne(id, transaction);
        if (
          drawing.status === 'Approved' ||
          drawing.approvedBy ||
          drawing.revisions.some((revision) =>
            ['Approved', 'For Construction'].includes(revision.status ?? ''),
          )
        ) {
          throw new ForbiddenException(
            'Approved drawings and their revisions cannot be deleted',
          );
        }
        const filenames = drawing.revisions
          .map((revision) => revision.storageFilename)
          .filter((name): name is string => Boolean(name));
        await drawing.destroy({ transaction });
        return filenames;
      },
    );

    await Promise.all(
      storageFilenames.map((name) => this.cdnService.deleteFile(name)),
    );
  }

  // ---- Revisions ----

  async addRevision(
    drawingId: string,
    dto: CreateDrawingRevisionDto,
    file: Express.Multer.File,
  ): Promise<DrawingRevision> {
    if (!file) {
      throw new BadRequestException('A file is required to create a revision');
    }

    await this.findOne(drawingId);
    if (extname(file.originalname).toLowerCase() === '.glb') {
      const header = Buffer.alloc(12);
      if (file.path) {
        const source = await open(file.path, 'r');
        try {
          await source.read(header);
        } finally {
          await source.close();
        }
      } else {
        file.buffer?.copy(header, 0, 0, header.length);
      }
      if (
        file.size < 20 ||
        header.toString('ascii', 0, 4) !== 'glTF' ||
        header.readUInt32LE(4) !== 2 ||
        header.readUInt32LE(8) !== file.size
      ) {
        throw new BadRequestException(
          'Upload a valid glTF 2.0 binary (.glb) model',
        );
      }
    }
    const { filename, url } = await this.cdnService.uploadFile(
      file,
      'drawings',
    );

    let saved: { revision: DrawingRevision; projectId: string };
    let revisionLabel = dto.revision;
    try {
      saved = await this.drawingModel.sequelize!.transaction(
        async (transaction) => {
          const drawing = await this.findOne(drawingId, transaction);
          if (dto.baseRevisionId) {
            const latest = await this.revisionModel.findOne({
              where: { drawingId },
              order: [
                ['created_at', 'DESC'],
                ['id', 'DESC'],
              ],
              transaction,
              lock: transaction.LOCK.UPDATE,
            });
            if (latest?.id !== dto.baseRevisionId) {
              throw new ConflictException(
                'A newer drawing revision is available. Reopen it before saving redlines.',
              );
            }
          }
          revisionLabel ??= this.computeNextRevisionLabel(drawing);
          const revision = await this.revisionModel.create(
            {
              drawingId,
              revision: revisionLabel,
              issueDate: dto.issueDate ?? new Date().toISOString().slice(0, 10),
              issuePurpose: dto.issuePurpose,
              status: 'Draft',
              filename: originalDrawingFilename(file.originalname),
              storageFilename: filename,
              url,
              mime: file.mimetype,
              size: file.size,
              remarks: dto.remarks,
              uploadedBy: dto.uploadedBy,
              uploadedByName: dto.uploadedByName,
            } as any,
            { transaction },
          );
          await drawing.update(
            {
              status: 'Draft',
              approvedBy: null,
              issuePurpose: dto.issuePurpose ?? drawing.issuePurpose,
            },
            { transaction },
          );
          await markFileApprovalChanged(
            this.drawingModel.sequelize!,
            'drawing',
            drawingId,
            transaction,
          );
          if (drawing.requirementId) {
            const requirement = await this.requirementModel.findByPk(
              drawing.requirementId,
              { transaction },
            );
            await requirement?.update(
              { isCompleted: false, completedAt: null },
              { transaction },
            );
          }
          return { revision, projectId: drawing.projectId };
        },
      );
    } catch (error) {
      await this.cdnService.deleteFile(filename);

      if (error instanceof UniqueConstraintError) {
        throw new ConflictException(
          `Revision "${revisionLabel}" already exists for this drawing`,
        );
      }
      throw error;
    }

    await this.gateEngine.invalidateReadinessCache(saved.projectId);
    return saved.revision;
  }

  async listRevisions(drawingId: string): Promise<DrawingRevision[]> {
    await this.findOne(drawingId);

    return this.revisionModel.findAll({
      where: { drawingId },
      order: [['created_at', 'DESC']],
    });
  }

  async removeRevision(drawingId: string, revisionId: string): Promise<void> {
    const storageFilename = await this.drawingModel.sequelize!.transaction(
      async (transaction) => {
        const drawing = await this.findOne(drawingId, transaction);
        const revision = drawing.revisions.find((row) => row.id === revisionId);
        if (!revision) {
          throw new NotFoundException(
            `Revision ${revisionId} not found for drawing ${drawingId}`,
          );
        }
        if (
          ['Approved', 'For Construction'].includes(drawing.status ?? '') ||
          ['Approved', 'For Construction'].includes(revision.status ?? '')
        ) {
          throw new ForbiddenException(
            'Approved drawing revisions cannot be deleted',
          );
        }
        await revision.destroy({ transaction });
        return revision.storageFilename;
      },
    );

    if (storageFilename) {
      await this.cdnService.deleteFile(storageFilename);
    }
  }

  async downloadFile(storageFilename: string): Promise<Buffer> {
    return this.cdnService.downloadFile(storageFilename);
  }

  async streamFile(
    storageFilename: string,
    destination: import('stream').Writable,
  ) {
    return this.cdnService.streamFile(storageFilename, destination);
  }

  // ---- Helpers ----

  /**
   * Drawing versions: the first upload is V0, then V1, V2…
   * Older drawings that used letters (A, B…) keep counting in letters.
   */
  async projectName(projectId: string): Promise<string | undefined> {
    const [rows] = await this.drawingModel.sequelize!.query(
      'SELECT name FROM projects WHERE id = :id',
      { replacements: { id: projectId } },
    );
    return (rows as { name: string }[])[0]?.name;
  }

  /** One PDF with the latest version of every drawing of a project's trade (drawing category). */
  async buildDocket(projectId: string, documentTypeId: string) {
    const drawings = await this.drawingModel.findAll({
      where: { projectId, documentTypeId },
      include: DRAWING_INCLUDES,
    });
    const type = await this.documentTypeModel.findByPk(documentTypeId);
    const label = String(type?.name || 'Drawings');
    return this.renderDocket(
      projectId,
      label,
      `${label} Drawing Docket`,
      drawings,
    );
  }

  async buildPhaseDocket(
    projectId: string,
    phaseCode: string,
    constructionOnly = false,
  ) {
    const phaseName =
      phaseCode === '06_TENDER'
        ? 'Tender Drawings'
        : phaseCode === '07_WORKING'
          ? 'Working Drawings'
          : null;
    if (!phaseName) throw new BadRequestException('Unsupported drawing phase');
    if (constructionOnly && phaseCode !== '07_WORKING') {
      throw new BadRequestException(
        'For Construction sets contain working drawings only',
      );
    }
    const types = await this.documentTypeModel.findAll({
      where: { phaseCode, targetType: 'DRAWING' },
      attributes: ['id'],
    });
    const drawings = await this.drawingModel.findAll({
      where: {
        projectId,
        [Op.or]: [
          { documentTypeId: { [Op.in]: types.map((type) => type.id) } },
          { documentTypeId: null, phaseCode },
        ],
      },
      include: DRAWING_INCLUDES,
    });
    return this.renderDocket(
      projectId,
      constructionOnly ? 'For Construction' : phaseName,
      constructionOnly ? 'For Construction Docket' : `${phaseName} Docket`,
      drawings,
      constructionOnly,
    );
  }

  private async renderDocket(
    projectId: string,
    label: string,
    document: string,
    drawings: Drawing[],
    constructionOnly = false,
  ) {
    const entries = docketEntries(
      drawings
        .filter((d) => !constructionOnly || d.status !== 'Superseded')
        .map((d) => {
          const data = d.get({ plain: true }) as any;
          if (constructionOnly)
            data.revisions = data.revisions?.filter(
              (r) => r.status === 'For Construction',
            );
          return data;
        }),
    );
    if (!entries.length)
      throw new NotFoundException(
        constructionOnly
          ? 'No drawings have been issued For Construction'
          : 'No uploaded drawings for this docket yet',
      );
    const project = await this.projectName(projectId);
    const bytes = await buildDocketPdf(
      entries,
      { project: project || 'Project', trade: label },
      (f) => this.cdnService.downloadFile(f),
    );
    const filename = projectDownloadName({
      project,
      document,
    });
    return { buffer: Buffer.from(bytes), filename, count: entries.length };
  }

  private computeNextRevisionLabel(drawing: Drawing): string {
    const labels = (drawing.revisions ?? []).map((r) =>
      String(r.revision || ''),
    );
    if (labels.length === 0) return 'V0';
    const numbered = labels
      .map((l) => /^V(\d+)$/i.exec(l))
      .filter(Boolean)
      .map((m) => Number(m![1]));
    if (numbered.length) return `V${Math.max(...numbered) + 1}`;
    const letters = labels.filter((l) => /^[A-Y]$/.test(l)).sort();
    const last = letters[letters.length - 1];
    if (last) return String.fromCharCode(last.charCodeAt(0) + 1);
    return `V${labels.length}`;
  }
}
