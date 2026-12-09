import {
  Controller,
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
  ) {}

  private assertAccess(user: CurrentUserPayload) {
    assertLibraryAccess(user, '/projects/file-manager');
    if (!canOpenProjectDocumentRoute(user, '/projects/project-files')) {
      throw new ForbiddenException('Project file manager is unavailable');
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
          ...(isBuildFileKind(file.kind)
            ? {
                canQueueNas:
                  projectArchivesEnabled() &&
                  user.permissions.includes('settings:update') &&
                  Boolean(file.storageFilename) &&
                  !file.archiveReady &&
                  !file.state,
              }
            : {}),
          nasStatus:
            file.state === 'uploaded'
              ? file.state
              : file.archiveReady &&
                  file.storageFilename &&
                  projectArchivesEnabled()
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
    @Param('kind') kind: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() { user }: Request,
  ) {
    this.assertAccess(user);
    if (
      !projectArchivesEnabled() ||
      !user.permissions.includes('settings:update')
    ) {
      throw new ForbiddenException('NAS archiving is unavailable');
    }
    if (!isBuildFileKind(kind))
      throw new NotFoundException('Build file unavailable');
    const typeIds = visibleBuildFolders(user).map((type) => type.id);
    const [file] = await queryProjectFiles(this.db, {
      projectId,
      typeIds,
      id,
      kind,
    });
    if (!file?.storageFilename)
      throw new NotFoundException('Build file unavailable');
    await this.db.query(
      `INSERT INTO project_file_nas_transfers (file_key, state, requested_at)
       VALUES (:key, 'queued', NOW())
       ON DUPLICATE KEY UPDATE requested_at = COALESCE(requested_at, NOW())`,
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
      kind === 'plan'
    ) {
      const pdf = await generator[kind].export(id, user);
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
