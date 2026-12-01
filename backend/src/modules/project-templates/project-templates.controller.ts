import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import type { Response } from 'express';
import { RequirePermission } from '@/common/decorator/require-permission.decorator';
import { downloadDisposition } from '@/common/download-name';
import { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import { canOpenProjectDocumentRoute } from '@/common/security/project-document-access';
import { hiddenDocumentTypes } from '@/common/security/document-type-access';
import { CdnService } from '../cdn/cdn.service';
import { DiskUploadInterceptor, UploadRateGuard } from '../cdn/upload-security';
import { DocumentType } from '../documents/models/document-type.model';
import { ProjectTemplate } from './project-template.model';
import { canReadTemplateType } from './template-type-access';

function folderFor(type: DocumentType) {
  if (
    /^(MAT|EXEC|HANDOVER)_|AGREEMENT|PURCHASE_ORDER|WORK_ORDER|CHALLAN|PROCUREMENT|INVENTORY/.test(
      type.code,
    ) &&
    type.code !== 'MATERIAL_PALETTE'
  ) {
    return 'Build';
  }
  return /^(08|09)_/.test(type.phaseCode) ? 'Build' : 'Design';
}

@Controller('project-templates')
export class ProjectTemplatesController {
  constructor(private readonly cdn: CdnService) {}

  private assertLibraryAccess(actor: CurrentUserPayload) {
    if (
      actor.roleName?.trim().toUpperCase() === 'CLIENT' ||
      !canOpenProjectDocumentRoute(actor, '/projects/file-manager') ||
      !canOpenProjectDocumentRoute(actor, '/command-center/file-manager')
    ) {
      throw new ForbiddenException('Template library is unavailable');
    }
  }

  private async visibleTypes(actor: CurrentUserPayload) {
    this.assertLibraryAccess(actor);
    const hidden = new Set(hiddenDocumentTypes(actor));
    const types = await DocumentType.findAll({
      where: { isActive: true },
      attributes: ['id', 'name', 'code', 'phaseCode', 'targetType'],
      order: [
        ['name', 'ASC'],
        ['id', 'ASC'],
      ],
    });
    return types.filter(
      (type) =>
        !hidden.has(type.id.toLowerCase()) && canReadTemplateType(actor, type),
    );
  }

  @RequirePermission('templates:open')
  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@Req() req: { user: CurrentUserPayload }) {
    const types = await this.visibleTypes(req.user);
    const files = types.length
      ? await ProjectTemplate.findAll({
          attributes: ['id', 'name', 'documentTypeId'],
          where: { documentTypeId: types.map(({ id }) => id) },
          order: [
            ['name', 'ASC'],
            ['id', 'ASC'],
          ],
        })
      : [];
    const byType = new Map<string, { id: string; name: string }[]>();
    for (const { id, name, documentTypeId } of files) {
      const group = byType.get(documentTypeId) ?? [];
      group.push({ id, name });
      byType.set(documentTypeId, group);
    }
    return types.map((type) => ({
      id: type.id,
      name: type.name,
      folder: folderFor(type),
      files: byType.get(type.id) ?? [],
    }));
  }

  @RequirePermission('templates:open')
  @Post('types/:typeId/files')
  @UseGuards(UploadRateGuard)
  @UseInterceptors(DiskUploadInterceptor)
  async upload(
    @Param('typeId', ParseUUIDPipe) typeId: string,
    @Req() req: { user: CurrentUserPayload },
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<{ id: string; name: string }> {
    this.assertLibraryAccess(req.user);
    if (req.user.roleName !== 'SUPERADMIN') {
      throw new ForbiddenException('Only Super Admins can upload templates');
    }
    if (!file?.size) throw new BadRequestException('Choose a template file');
    if (!(await this.visibleTypes(req.user)).some(({ id }) => id === typeId)) {
      throw new NotFoundException('Document type not available');
    }
    const name = file.originalname.trim();
    if (!name || name.length > 255) {
      throw new BadRequestException(
        'Use a filename between 1 and 255 characters',
      );
    }
    const { filename } = await this.cdn.uploadFile(file);
    try {
      const template = await ProjectTemplate.create({
        documentTypeId: typeId,
        name,
        storageFilename: filename,
      });
      return { id: template.id, name: template.name };
    } catch (error) {
      await this.cdn.deleteFile(filename).catch(() => undefined);
      throw error;
    }
  }

  @RequirePermission('templates:open')
  @Get('files/:fileId/download')
  async download(
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Req() req: { user: CurrentUserPayload },
    @Res() res: Response,
  ) {
    const types = await this.visibleTypes(req.user);
    const file =
      types.length &&
      (await ProjectTemplate.findOne({
        where: { id: fileId, documentTypeId: types.map(({ id }) => id) },
      }));
    if (!file) throw new NotFoundException('Template not available');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', downloadDisposition(file.name));
    res.setHeader('Content-Type', 'application/octet-stream');
    try {
      await this.cdn.streamFile(file.storageFilename, res);
    } catch (error) {
      if (res.headersSent || res.destroyed) throw error;
      const code = (error as { code?: string | number })?.code;
      if (code !== 'ENOENT' && code !== 2) {
        throw error;
      }
      res.removeHeader('Content-Disposition');
      res.removeHeader('Content-Type');
      throw new NotFoundException('Template not available');
    }
  }
}
