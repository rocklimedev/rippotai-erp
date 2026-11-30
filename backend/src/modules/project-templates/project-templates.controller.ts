import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Req,
  Res,
} from '@nestjs/common';
import { Op } from 'sequelize';
import type { Response } from 'express';
import { RequirePermission } from '@/common/decorator/require-permission.decorator';
import { downloadDisposition, downloadName } from '@/common/download-name';
import { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import {
  canOpenProjectDocumentRoute,
  canReadProjectDocument,
  uploadedDocumentRoute,
} from '@/common/security/project-document-access';
import { hiddenDocumentTypes } from '@/common/security/document-type-access';
import { BriefPdfService } from '../brief/brief-pdf.service';
import { ProjectBrief } from '../brief/models/project-brief.model';
import { CdnService } from '../cdn/cdn.service';
import { Document } from '../documents/models/document.model';
import { DocumentType } from '../documents/models/document-type.model';
import { Drawing } from '../documents/models/drawing.model';
import { DrawingRevision } from '../documents/models/drawing-revision.model';
import { Project } from '../projects/models/projects.model';
import { SiteRecce } from '../reki/models/site-recce.model';
import { SiteReccePdfService } from '../reki/reki-pdf.service';
import { ScopeOfWork } from '../scope-of-work/models/scope-of-work.model';
import { ScopeOfWorkPdfService } from '../scope-of-work/scope-of-work-pdf.service';
import { BuildTemplatesService } from './build-templates.service';

type FileEntry = {
  id: string;
  name: string;
  folder: 'Design' | 'Build';
  mime?: string | null;
  size?: number | null;
  storage?: string;
  generate?: () => Promise<{ bytes: Buffer; filename?: string }>;
};

function area(
  type?: DocumentType | null,
  phaseCode?: string | null,
): FileEntry['folder'] {
  const code = type?.code ?? '';
  if (
    /^(MAT|EXEC|HANDOVER)_|AGREEMENT|PURCHASE_ORDER|WORK_ORDER|CHALLAN|PROCUREMENT|INVENTORY/.test(
      code,
    ) &&
    code !== 'MATERIAL_PALETTE'
  )
    return 'Build';
  return /^(08|09)_/.test(type?.phaseCode || phaseCode || '')
    ? 'Build'
    : 'Design';
}

@Controller('project-templates')
export class ProjectTemplatesController {
  constructor(
    private readonly cdn: CdnService,
    private readonly briefPdf: BriefPdfService,
    private readonly reccePdf: SiteReccePdfService,
    private readonly scopePdf: ScopeOfWorkPdfService,
    private readonly build: BuildTemplatesService,
  ) {}

  private async projects(actor: CurrentUserPayload, id?: string) {
    if (
      actor.roleName?.trim().toUpperCase() === 'CLIENT' ||
      !canOpenProjectDocumentRoute(actor, '/projects/file-manager') ||
      !canOpenProjectDocumentRoute(actor, '/command-center/file-manager')
    ) {
      throw new NotFoundException('Project not available');
    }
    return Project.findAll({
      attributes: ['id', 'name'],
      where: {
        archived_at: null,
        ...(id ? { id } : {}),
      },
      order: [['name', 'ASC']],
    });
  }

  @RequirePermission('templates:open')
  @Get()
  @Header('Cache-Control', 'private, no-store')
  listProjects(@Req() req: { user: CurrentUserPayload }) {
    return this.projects(req.user);
  }

  private async entries(
    project: Project,
    actor: CurrentUserPayload,
  ): Promise<FileEntry[]> {
    const hidden = new Set(hiddenDocumentTypes(actor));
    const visible = (typeId?: string | null) =>
      !typeId || !hidden.has(typeId.toLowerCase());
    const allowed = (permission: string) =>
      actor.permissions.includes(permission);
    const id = project.id;
    const [documents, drawings, types] = await Promise.all([
      allowed('documents:read')
        ? Document.findAll({
            where: { projectId: id, storageFilename: { [Op.ne]: null } },
            include: [DocumentType],
          })
        : [],
      allowed('drawings:read')
        ? Drawing.findAll({
            where: { projectId: id },
            include: [
              {
                model: DrawingRevision,
                separate: true,
                limit: 1,
                order: [
                  ['created_at', 'DESC'],
                  ['id', 'DESC'],
                ],
              },
              DocumentType,
            ],
          })
        : [],
      DocumentType.findAll({
        attributes: ['id', 'code'],
        where: {
          [Op.or]: [
            {
              code: [
                'BRIEF_CLIENT_BRIEF',
                'RECCE_SITE_RECCE',
                'BRIEF_SCOPE_OF_WORK',
              ],
            },
            ...(hidden.size ? [{ id: [...hidden] }] : []),
          ],
        },
      }),
    ]);
    const files: FileEntry[] = [];
    for (const row of documents) {
      const source = uploadedDocumentRoute(
        row.documentType?.code,
        row.documentType?.phaseCode,
        false,
      );
      const detail = `/projects/documents/${row.id}`;
      const paths = source ? [source, detail] : [detail];
      if (source === '/design/pre-design') paths.push(`${source}/${id}`);
      if (
        !row.storageFilename ||
        !visible(row.documentTypeId) ||
        !canReadProjectDocument(actor, 'documents', ...paths)
      )
        continue;
      files.push({
        id: row.id,
        folder: area(row.documentType),
        mime: row.mime,
        size: row.size,
        name: downloadName(
          [project.name, row.title || row.filename],
          row.storageFilename,
          'Document',
        ),
        storage: row.storageFilename,
      });
    }
    for (const drawing of drawings) {
      const revision = drawing.revisions[0];
      const source = uploadedDocumentRoute(
        drawing.documentType?.code,
        drawing.phaseCode || drawing.documentType?.phaseCode,
        true,
      );
      const paths = source ? [source] : [`/design-studio/${drawing.id}`];
      if (source === '/design/pre-design') paths.push(`${source}/${id}`);
      if (
        !revision?.storageFilename ||
        !visible(drawing.documentTypeId) ||
        !canReadProjectDocument(actor, 'drawings', ...paths)
      )
        continue;
      files.push({
        id: revision.id,
        folder: area(drawing.documentType, drawing.phaseCode),
        mime: revision.mime,
        size: revision.size,
        storage: revision.storageFilename,
        name: downloadName(
          [
            drawing.title || revision.filename,
            drawing.phaseCode === '03_PRE_DESIGN' ||
            ['PRE_EXISTING_LAYOUT', 'PRE_PROPOSED_LAYOUT'].includes(
              drawing.documentType?.code ?? '',
            )
              ? null
              : drawing.drawingNumber,
            revision.revision,
          ],
          revision.storageFilename,
          'Drawing',
        ),
      });
    }
    const nativeAllowed = (code: string, permission: string) =>
      allowed(permission) &&
      types.some((type) => type.code === code && visible(type.id));
    const [brief, recce, scope] = await Promise.all([
      nativeAllowed('BRIEF_CLIENT_BRIEF', 'project-briefs:read')
        ? ProjectBrief.findOne({
            where: { projectId: id },
            order: [
              ['version', 'DESC'],
              ['id', 'DESC'],
            ],
          })
        : null,
      nativeAllowed('RECCE_SITE_RECCE', 'site-recces:read')
        ? SiteRecce.findOne({
            where: { project_id: id },
            order: [
              ['created_at', 'DESC'],
              ['id', 'DESC'],
            ],
          })
        : null,
      nativeAllowed('BRIEF_SCOPE_OF_WORK', 'scope-of-work:read')
        ? ScopeOfWork.findOne({
            where: { projectId: id },
            order: [
              ['version', 'DESC'],
              ['id', 'DESC'],
            ],
          })
        : null,
    ]);
    if (
      brief &&
      canReadProjectDocument(
        actor,
        'project-briefs',
        '/crm/brief/all',
        `/crm/brief/${brief.id}`,
      )
    )
      files.push(
        this.pdf(brief.id, 'Client Brief', project.name, brief.version, () =>
          this.briefPdf.export(brief.id, actor),
        ),
      );
    if (
      recce &&
      canReadProjectDocument(
        actor,
        'site-recces',
        '/crm/recce/all',
        `/crm/recce/${recce.id}`,
      )
    )
      files.push(
        this.pdf(recce.id, 'Site Recce', project.name, 1, () =>
          this.reccePdf.export(recce.id, actor),
        ),
      );
    if (
      scope &&
      canReadProjectDocument(
        actor,
        'scope-of-work',
        '/crm/scope-of-work/all',
        `/crm/scope-of-work/${scope.id}`,
      )
    )
      files.push(
        this.pdf(scope.id, 'Scope of Work', project.name, scope.version, () =>
          this.scopePdf.export(scope.id, actor),
        ),
      );
    const hiddenCodes = new Set(
      types.filter((type) => !visible(type.id)).map((type) => type.code),
    );
    files.push(
      ...(await this.build.entries(project, actor, (codes) =>
        codes.every((code) => !hiddenCodes.has(code)),
      )),
    );
    return files.sort((a, b) => a.name.localeCompare(b.name));
  }

  private pdf(
    id: string,
    title: string,
    project: string,
    version: number,
    generate: FileEntry['generate'],
  ): FileEntry {
    return {
      id,
      name: downloadName(
        [title, project, 'v' + (version || 1)],
        'export.pdf',
        title,
      ),
      folder: 'Design',
      mime: 'application/pdf',
      generate,
    };
  }

  private async projectEntries(id: string, actor: CurrentUserPayload) {
    const [project] = await this.projects(actor, id);
    if (!project) throw new NotFoundException('Project not available');
    return this.entries(project, actor);
  }

  @RequirePermission('templates:open')
  @Get(':projectId/files')
  @Header('Cache-Control', 'private, no-store')
  async listFiles(
    @Param('projectId', ParseUUIDPipe) id: string,
    @Req() req: { user: CurrentUserPayload },
  ) {
    const files = await this.projectEntries(id, req.user);
    return files.map(({ id, name, folder, mime, size }) => ({
      id,
      name,
      folder,
      mime,
      size,
    }));
  }

  @RequirePermission('templates:open')
  @Get(':projectId/files/:fileId/download')
  async download(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('fileId') fileId: string,
    @Req() req: { user: CurrentUserPayload },
    @Res() res: Response,
  ) {
    const file = (await this.projectEntries(projectId, req.user)).find(
      ({ id }) => id === fileId,
    );
    if (!file) throw new NotFoundException('File not available');
    const result = file.generate ? await file.generate() : null;
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader(
      'Content-Disposition',
      downloadDisposition(result?.filename || file.name),
    );
    res.setHeader('Content-Type', file.mime || 'application/octet-stream');
    if (result) return res.end(result.bytes);
    try {
      await this.cdn.streamFile(file.storage!, res);
    } catch (error) {
      if (
        (error as NodeJS.ErrnoException)?.code !== 'ENOENT' ||
        res.headersSent
      ) {
        throw error;
      }
      res.removeHeader('Content-Disposition');
      throw new NotFoundException('File not available');
    }
  }
}
