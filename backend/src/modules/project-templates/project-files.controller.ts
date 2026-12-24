import { ProcurementQuotationPdfService } from '../procurement-quotations/procurement-quotation-pdf.service';
import {
  Controller,
  ConflictException,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/sequelize';
import type { Response } from 'express';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { RequirePermission } from '@/common/decorator/require-permission.decorator';
import { downloadDisposition } from '@/common/download-name';
import { PROJECT_FINANCIAL_VALUES_PERMISSION } from '@/common/security/project-financial-values';
import type { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import {
  canOpenProjectDocumentRoute,
  canReadProjectDocument,
} from '@/common/security/project-document-access';
import { CdnService } from '../cdn/cdn.service';
import { BriefPdfService } from '../brief/brief-pdf.service';
import { Project } from '../projects/models/projects.model';
import { SiteReccePdfService } from '../reki/reki-pdf.service';
import { ScopeOfWorkPdfService } from '../scope-of-work/scope-of-work-pdf.service';
import { PaymentSchedulePdfService } from '../payments/payment-schedule-pdf.service';
import { PlanOfActionPdfService } from '../plan-of-action/plan-of-action-pdf.service';
import {
  assertLibraryAccess,
  libraryFolder,
  otherLibraryFolders,
  visibleLibraryTypes,
} from './library-folders';
import { projectArchivesEnabled } from './project-file-nas.worker';
import {
  ProjectFile,
  projectFileKey,
  queryProjectFiles,
} from './project-files';
import { isBuildFileKind, visibleBuildFolders } from './build-project-files';
import { buildProjectWorkbook } from './build-project-workbook';

type Request = { user: CurrentUserPayload };

@Controller('project-files')
export class ProjectFilesController {
  constructor(
    @InjectConnection() private readonly db: Sequelize,
    private readonly cdn: CdnService,
    private readonly briefs: BriefPdfService,
    private readonly recces: SiteReccePdfService,
    private readonly scopes: ScopeOfWorkPdfService,
    private readonly payments: PaymentSchedulePdfService,
    private readonly plans: PlanOfActionPdfService,
    private readonly quotations: ProcurementQuotationPdfService,
  ) {}

  private assertAccess(user: CurrentUserPayload) {
    assertLibraryAccess(user, '/projects/file-manager');
    if (!canOpenProjectDocumentRoute(user, '/projects/project-files')) {
      throw new ForbiddenException('Project file manager is unavailable');
    }
  }

  private canManageStaging(user: CurrentUserPayload) {
    return (
      projectArchivesEnabled() && user.permissions.includes('settings:update')
    );
  }

  private assertStagingManagement(user: CurrentUserPayload) {
    this.assertAccess(user);
    if (!this.canManageStaging(user)) {
      throw new ForbiddenException('NAS archiving is unavailable');
    }
  }

  private async visibleFolders(user: CurrentUserPayload) {
    this.assertAccess(user);
    const types = (
      await visibleLibraryTypes(user, '/projects/file-manager')
    ).map((type) => ({
      id: type.id,
      name: type.name,
      ...libraryFolder(type),
    }));
    if (canReadProjectDocument(user, 'documents', '/projects/documents/:id')) {
      types.push({
        id: 'other-documents',
        ...otherLibraryFolders['other-documents'],
      });
    }
    if (canReadProjectDocument(user, 'drawings', '/design-studio/:id')) {
      types.push({
        id: 'other-drawings',
        ...otherLibraryFolders['other-drawings'],
      });
      types.push({
        id: 'other-build-drawings',
        ...otherLibraryFolders['other-build-drawings'],
      });
      if (canOpenProjectDocumentRoute(user, '/design/pre-design')) {
        types.push({
          id: 'other-pre-design-drawings',
          ...otherLibraryFolders['other-pre-design-drawings'],
        });
      }
    }
    return [...types, ...visibleBuildFolders(user)];
  }

  @RequirePermission('templates:open')
  @Get()
  @Header('Cache-Control', 'private, no-store')
  async projects(@Req() { user }: Request) {
    this.assertAccess(user);
    return Project.findAll({
      attributes: ['id', 'name'],
      order: [
        ['name', 'ASC'],
        ['id', 'ASC'],
      ],
    });
  }

  @RequirePermission('templates:open')
  @Get('staging')
  @Header('Cache-Control', 'private, no-store')
  async staging(@Req() { user }: Request) {
    const folders = await this.visibleFolders(user);
    const files = await queryProjectFiles(this.db, {
      staging: true,
      typeIds: folders.map(({ id }) => id),
    });
    const canManage = this.canManageStaging(user);
    return {
      enabled: projectArchivesEnabled(),
      canManage,
      files: files.map((file) => {
        const canArchive = Boolean(file.storageFilename && file.archiveReady);
        const blocked = !file.storageFilename
          ? 'The original file is missing. Upload a replacement from its project.'
          : undefined;
        return {
          id: file.id,
          kind: file.kind,
          name: file.name,
          revision: file.revision,
          projectId: file.projectId,
          projectName: file.projectName,
          updatedAt: file.transferUpdatedAt,
          status:
            file.state === 'uploaded'
              ? 'uploaded'
              : blocked
                ? 'blocked'
                : file.staleTransfer
                  ? 'retry'
                  : (file.state ?? 'pending'),
          blocked: file.state === 'uploaded' ? undefined : blocked,
          canQueue:
            canManage &&
            canArchive &&
            (!file.state ||
              file.state === 'retry' ||
              Boolean(file.staleTransfer)),
        };
      }),
    };
  }

  @RequirePermission('templates:open')
  @Post('staging/sync')
  @HttpCode(200)
  async syncStaging(@Req() { user }: Request) {
    this.assertStagingManagement(user);
    const folders = await this.visibleFolders(user);
    const files = await queryProjectFiles(this.db, {
      staging: true,
      sync: true,
      typeIds: folders.map(({ id }) => id),
    });
    const pending = files.filter((file) => !file.state);
    let queued = 0;
    for (let offset = 0; offset < pending.length; offset += 250) {
      const keys = pending.slice(offset, offset + 250).map(projectFileKey);
      const [, inserted] = await this.db.query(
        `INSERT IGNORE INTO project_file_nas_transfers (file_key, state)
         VALUES ${keys.map(() => "(?, 'queued')").join(', ')}`,
        { type: QueryTypes.INSERT, replacements: keys },
      );
      queued += inserted;
    }
    const uploaded = files.filter(({ state }) => state === 'uploaded').length;
    return {
      eligible: files.length,
      uploaded,
      pending: files.length - uploaded,
      queued,
    };
  }

  @RequirePermission('templates:open')
  @Get(':projectId')
  @Header('Cache-Control', 'private, no-store')
  async list(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Req() { user }: Request,
  ) {
    const types = await this.visibleFolders(user);
    const files = await queryProjectFiles(this.db, {
      projectId,
      typeIds: types.map(({ id }) => id),
    });
    const byType = new Map<string, typeof files>();
    for (const file of files) {
      const group = byType.get(file.typeId) ?? [];
      group.push(file);
      byType.set(file.typeId, group);
    }
    return types
      .filter(
        (type) =>
          byType.has(type.id) ||
          (type.folder !== 'Build' && !type.id.startsWith('other-')),
      )
      .map((type) => ({
        ...type,
        files: (byType.get(type.id) ?? []).map((file) => ({
          id: file.id,
          kind: file.kind,
          name: file.name,
          revision: file.revision,
          approved: Boolean(file.approved),
          canDownload: Boolean(file.storageFilename),
          ...(isBuildFileKind(file.kind) || file.kind === 'quotation'
            ? {
                canQueueNas:
                  projectArchivesEnabled() &&
                  user.permissions.includes('settings:update') &&
                  Boolean(file.storageFilename) &&
                  Boolean(file.archiveReady) &&
                  (!file.state ||
                    file.state === 'retry' ||
                    Boolean(file.staleTransfer)),
              }
            : {}),
          nasStatus:
            file.archiveReady &&
            file.storageFilename &&
            (projectArchivesEnabled() || file.state === 'uploaded')
              ? (file.state ?? 'queued')
              : null,
        })),
      }));
  }

  @RequirePermission('templates:open')
  @Post(':projectId/:kind/:id/archive')
  @HttpCode(202)
  async archive(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('kind') kind: ProjectFile['kind'],
    @Param('id', ParseUUIDPipe) id: string,
    @Req() { user }: Request,
  ) {
    this.assertStagingManagement(user);
    const build = isBuildFileKind(kind);
    const folders = build
      ? visibleBuildFolders(user)
      : await this.visibleFolders(user);
    const typeIds = folders.map((type) => type.id);
    const [file] = await queryProjectFiles(this.db, {
      projectId,
      typeIds,
      id,
      kind,
    });
    if (!file?.storageFilename)
      throw new NotFoundException('The original project file is unavailable');
    if (!file.archiveReady)
      throw new ConflictException(
        'This file does not qualify for NAS archiving',
      );
    await this.db.query(
      `INSERT INTO project_file_nas_transfers (file_key, state)
       VALUES (:key, 'queued')
       ON DUPLICATE KEY UPDATE
         state = IF(
           state = 'retry' OR (state IN ('staging', 'uploading') AND updated_at < NOW() - INTERVAL 30 MINUTE),
           'queued', state
         )`,
      { replacements: { key: projectFileKey(file) } },
    );
    return { queued: true };
  }

  @RequirePermission('templates:open')
  @Get(':projectId/:kind/:id/download')
  @Header('Cache-Control', 'private, no-store')
  async download(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('kind') kind: ProjectFile['kind'],
    @Param('id', ParseUUIDPipe) id: string,
    @Req() { user }: Request,
    @Res() response: Response,
  ) {
    if (
      ![
        'drawing',
        'document',
        'document-version',
        'brief',
        'recce',
        'scope',
        'payment',
        'plan',
        'quotation',
      ].includes(kind) &&
      !isBuildFileKind(kind)
    ) {
      throw new NotFoundException('Project file unavailable');
    }
    const types = await this.visibleFolders(user);
    const [file] = await queryProjectFiles(this.db, {
      projectId,
      typeIds: types.map((type) => type.id),
      id,
      kind,
    });
    if (!file?.storageFilename)
      throw new NotFoundException('Project file unavailable');
    if (isBuildFileKind(kind)) {
      const workbook = await buildProjectWorkbook(
        this.db,
        kind,
        { id, projectId },
        user.permissions.includes(PROJECT_FINANCIAL_VALUES_PERMISSION),
      );
      response.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      response.setHeader('Content-Disposition', downloadDisposition(file.name));
      response.end(workbook);
      return;
    }
    const generator = {
      brief: this.briefs,
      recce: this.recces,
      scope: this.scopes,
      payment: this.payments,
      plan: this.plans,
    };
    if (
      kind === 'brief' ||
      kind === 'recce' ||
      kind === 'scope' ||
      kind === 'payment' ||
      kind === 'quotation' ||
      kind === 'plan'
    ) {
      const pdf = kind === 'quotation'
        ? await this.quotations.export(id, Number(file.revision), user)
        : await generator[kind].export(id, user);
      response.setHeader('Content-Type', 'application/pdf');
      response.setHeader(
        'Content-Disposition',
        downloadDisposition(pdf.filename),
      );
      response.end(pdf.bytes);
      return;
    }
    response.setHeader('Content-Type', 'application/octet-stream');
    response.setHeader('Content-Disposition', downloadDisposition(file.name));
    try {
      await this.cdn.streamFile(file.storageFilename, response);
    } catch (error) {
      if (response.destroyed || response.writableEnded) return;
      if (response.headersSent) {
        response.destroy();
        return;
      }
      const code = (error as { code?: string | number })?.code;
      if (code === 'ENOENT' || code === 2) {
        throw new NotFoundException('Project file unavailable');
      }
      throw error;
    }
  }
}
