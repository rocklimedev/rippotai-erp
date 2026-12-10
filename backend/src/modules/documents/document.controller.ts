import { RequirePermission } from '@/common/decorator/require-permission.decorator';
import {
  ApprovalPolicyService,
  type ApprovalActor,
} from '../doc-flow/approval-policy.service';
import { CurrentUser } from '@/common/decorator/current-user.decorator';
import {
  assertDocumentTypeAccess,
  hiddenDocumentTypes,
} from '@/common/security/document-type-access';
import type { DocumentTypeActor } from '@/common/security/document-type-access';
import { DocumentTypeAccessGuard } from './document-type-access.guard';
import {
  downloadDisposition,
  projectDownloadName,
} from '@/common/download-name';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
  UseGuards,
} from '@nestjs/common';
import { DiskUploadInterceptor, UploadRateGuard } from '../cdn/upload-security';

import type { Response } from 'express';

import { DocumentsService } from './document.service';
import { DocumentsDashboardService } from './documents-dashboard.service';

import { CreateDocumentDto } from './dto/create-document.dto';
import { UpdateDocumentDto } from './dto/update-document.dto';
import { CreateDocumentVersionDto } from './dto/create-document-version.dto';
import { CreateDocumentAttachmentDto } from './dto/create-document-attachment.dto';

@Controller('documents')
@UseGuards(DocumentTypeAccessGuard)
export class DocumentsController {
  constructor(
    private readonly documentsService: DocumentsService,
    private readonly documentsDashboardService: DocumentsDashboardService,
    private readonly approvalPolicy: ApprovalPolicyService,
  ) {}

  // ============================================================
  // DOCUMENT DASHBOARD
  // ============================================================

  @RequirePermission('documents:read')
  @Get('dashboard/stats')
  getDashboardStats(@CurrentUser() user?: DocumentTypeActor) {
    return this.documentsDashboardService.getDashboardStats(
      hiddenDocumentTypes(user),
    );
  }

  @RequirePermission('documents:read')
  @Get('dashboard/recent')
  getRecentDocuments(
    @Query('limit') limit?: string,
    @CurrentUser() user?: DocumentTypeActor,
  ) {
    const parsedLimit = limit ? Number(limit) : 6;

    return this.documentsDashboardService.getRecentDocuments(
      Number.isFinite(parsedLimit) ? parsedLimit : 6,
      hiddenDocumentTypes(user),
    );
  }

  @RequirePermission('documents:read')
  @Get('dashboard/pending')
  getPendingDocuments(@CurrentUser() user?: DocumentTypeActor) {
    return this.documentsDashboardService.getPendingDocuments(
      hiddenDocumentTypes(user),
    );
  }

  @RequirePermission('documents:read')
  @Get('dashboard/project-wise')
  getProjectWiseDocuments(
    @Query('limit') limit?: string,
    @CurrentUser() user?: DocumentTypeActor,
  ) {
    const parsedLimit = limit ? Number(limit) : 5;

    return this.documentsDashboardService.getProjectWiseDocuments(
      Number.isFinite(parsedLimit) ? parsedLimit : 5,
      hiddenDocumentTypes(user),
    );
  }

  // ============================================================
  // DOCUMENTS
  // ============================================================

  /**
   * POST /documents
   *
   * Create a document with optional file upload.
   */
  @RequirePermission('documents:create')
  @Post()
  @UseGuards(UploadRateGuard)
  @UseInterceptors(DiskUploadInterceptor)
  async create(
    @Body() dto: CreateDocumentDto,
    @UploadedFile() file?: Express.Multer.File,
    @CurrentUser() user?: DocumentTypeActor & ApprovalActor & { name?: string },
  ) {
    assertDocumentTypeAccess(user, dto.documentTypeId, 'create');
    if (dto.status === 'approved' || dto.status === 'rejected')
      await this.approvalPolicy.assertDecision(user ?? { id: '' }, 'document');
    return this.documentsService.create(
      file && user?.id
        ? { ...dto, uploadedBy: user.id, uploadedByName: user.name }
        : dto,
      file,
    );
  }

  /**
   * GET /documents
   *
   * Get all documents.
   *
   * Optional:
   * ?projectId=<uuid>
   * ?status=<status>
   * ?category=<category>
   * ?documentTypeId=<uuid>
   *
   * Examples:
   *
   * GET /documents
   * GET /documents?projectId=<uuid>
   * GET /documents?documentTypeId=<uuid>
   */
  @RequirePermission('documents:read')
  @Get()
  findAll(
    @Query('projectId') projectId?: string,
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Query('documentTypeId') documentTypeId?: string,
    @CurrentUser() user?: DocumentTypeActor,
  ) {
    return this.documentsService.findAll({
      projectId,
      status,
      category,
      documentTypeId,
      hiddenTypeIds: hiddenDocumentTypes(user),
    });
  }

  /**
   * GET /documents/:id
   */
  @RequirePermission('documents:read')
  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.documentsService.findOne(id);
  }

  @RequirePermission('documents:approve')
  @Post(':id/approve')
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: ApprovalActor,
  ) {
    return this.documentsService.approveUploaded(id, user.id);
  }

  /**
   * PATCH /documents/:id
   */
  @RequirePermission('documents:update')
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDocumentDto,
    @CurrentUser() user?: DocumentTypeActor,
  ) {
    assertDocumentTypeAccess(user, dto.documentTypeId, 'update');
    return this.documentsService.update(id, dto);
  }

  /**
   * POST /documents/:id/file
   */
  @RequirePermission('documents:update')
  @Post(':id/file')
  @UseGuards(UploadRateGuard)
  @UseInterceptors(DiskUploadInterceptor)
  replaceFile(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user?: ApprovalActor & { name?: string },
  ) {
    return this.documentsService.replaceFile(id, file, {
      uploadedBy: user?.id,
      uploadedByName: user?.name,
    });
  }

  /**
   * GET /documents/:id/download
   */
  @RequirePermission('documents:read')
  @Get(':id/download')
  async download(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    const document = await this.documentsService.findOne(id);

    if (!document.storageFilename) {
      return res.status(404).send({
        message: 'No file on this document',
      });
    }

    res.setHeader(
      'Content-Disposition',
      downloadDisposition(
        projectDownloadName({
          project: document.project?.name,
          document: document.title || document.filename,
          date: document.documentDate || document.createdAt,
          version: document.version,
          source: document.filename || document.storageFilename,
        }),
      ),
    );
    res.setHeader('Content-Type', document.mime ?? 'application/octet-stream');
    if (Number(document.size) > 0)
      res.setHeader('X-File-Size', String(document.size));
    try {
      await this.documentsService.streamFile(document.storageFilename, res);
    } catch (e) {
      // Missing file in storage (e.g. seeded record without an upload)
      // is a 404, not a server error.
      if ((e as NodeJS.ErrnoException)?.code === 'ENOENT') {
        return res.status(404).send({
          statusCode: 404,
          message: 'The file for this document is not in storage',
        });
      }
      throw e;
    }
  }

  // ============================================================
  // DOCUMENT LOCKING
  // ============================================================

  @RequirePermission('documents:update')
  @Patch(':id/lock')
  lock(
    @Param('id', ParseUUIDPipe) id: string,
    @Body('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.documentsService.lock(id, userId);
  }

  @RequirePermission('documents:update')
  @Patch(':id/unlock')
  unlock(
    @Param('id', ParseUUIDPipe) id: string,
    @Body('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.documentsService.unlock(id, userId);
  }

  // ============================================================
  // DELETE DOCUMENT
  // ============================================================

  @RequirePermission('documents:delete')
  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.documentsService.remove(id);
  }

  // ============================================================
  // DOCUMENT VERSIONS
  // ============================================================

  @RequirePermission('documents:create')
  @Post(':id/versions')
  @UseGuards(UploadRateGuard)
  @UseInterceptors(DiskUploadInterceptor)
  async addVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateDocumentVersionDto,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: ApprovalActor & { name?: string },
  ) {
    if (dto.status === 'approved' || dto.status === 'rejected')
      await this.approvalPolicy.assertDecision(user, 'document', id);
    return this.documentsService.addVersion(
      id,
      user?.id
        ? { ...dto, uploadedBy: user.id, uploadedByName: user.name }
        : dto,
      file,
    );
  }

  @RequirePermission('documents:read')
  @Get(':id/versions')
  listVersions(@Param('id', ParseUUIDPipe) id: string) {
    return this.documentsService.listVersions(id);
  }

  /** GET /documents/:id/versions/:versionId/download — one earlier revision's file. */
  @RequirePermission('documents:read')
  @Get(':id/versions/:versionId/download')
  async downloadVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Res() res: Response,
  ) {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    const document = await this.documentsService.findOne(id);
    const version = document.versions?.find((v) => v.id === versionId);
    if (!version?.storageFilename) {
      return res.status(404).send({ message: 'No file on this revision' });
    }
    res.setHeader(
      'Content-Disposition',
      downloadDisposition(
        projectDownloadName({
          project: document.project?.name,
          document: document.title || version.filename,
          date: document.documentDate || version.createdAt,
          version: version.version,
          source: version.filename || version.storageFilename,
        }),
      ),
    );
    res.setHeader('Content-Type', version.mime ?? 'application/octet-stream');
    if (Number(version.size) > 0)
      res.setHeader('X-File-Size', String(version.size));
    try {
      await this.documentsService.streamFile(version.storageFilename, res);
    } catch (e) {
      if ((e as NodeJS.ErrnoException)?.code === 'ENOENT') {
        return res.status(404).send({
          statusCode: 404,
          message: 'The file for this revision is not in storage',
        });
      }
      throw e;
    }
  }

  @RequirePermission('documents:delete')
  @Delete(':id/versions/:versionId')
  removeVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
  ) {
    return this.documentsService.removeVersion(id, versionId);
  }

  // ============================================================
  // DOCUMENT ATTACHMENTS
  // ============================================================

  @RequirePermission('documents:create')
  @Post(':id/attachments')
  @UseGuards(UploadRateGuard)
  @UseInterceptors(DiskUploadInterceptor)
  addAttachment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateDocumentAttachmentDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.documentsService.addAttachment(id, dto, file);
  }

  @RequirePermission('documents:read')
  @Get(':id/attachments')
  listAttachments(@Param('id', ParseUUIDPipe) id: string) {
    return this.documentsService.listAttachments(id);
  }

  @RequirePermission('documents:delete')
  @Delete(':id/attachments/:attachmentId')
  removeAttachment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
  ) {
    return this.documentsService.removeAttachment(id, attachmentId);
  }
}
