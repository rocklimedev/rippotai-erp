import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { RequirePermission } from '@/common/decorator/require-permission.decorator';
import type { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import { assertDocumentTypeAccess } from '@/common/security/document-type-access';
import { assertProjectAccess } from '@/common/security/project-access';
import { canOpenProjectDocumentRoute } from '@/common/security/project-document-access';
import { CdnService } from '../cdn/cdn.service';
import { signFileReference } from '../cdn/file-access';
import { DiskUploadInterceptor, UploadRateGuard } from '../cdn/upload-security';
import { DocumentType } from '../documents/models/document-type.model';
import { Project } from '../projects/models/projects.model';
import { SaveMaterialPaletteDto } from './material-palette.dto';

type ActorRequest = { user: CurrentUserPayload };

@Controller('material-palettes/:projectId')
export class MaterialPaletteController {
  constructor(
    @InjectConnection() private readonly db: Sequelize,
    private readonly cdn: CdnService,
  ) {}

  private async assertAccess(
    projectId: string,
    actor: CurrentUserPayload,
    action: 'read' | 'update',
  ) {
    assertProjectAccess(projectId);
    if (!canOpenProjectDocumentRoute(actor, '/design/material-palette')) {
      throw new ForbiddenException('Material Palette is unavailable');
    }
    const type = await DocumentType.findOne({
      where: { code: 'DES_MATERIAL_PALETTE' },
    });
    assertDocumentTypeAccess(actor, type?.id, action);
    if (!(await Project.findByPk(projectId, { attributes: ['id'] }))) {
      throw new NotFoundException('Project not found');
    }
  }

  private imageKeys(spaces: SaveMaterialPaletteDto['spaces']) {
    return [
      ...new Set(
        spaces.flatMap((space) =>
          space.materials.flatMap((material) =>
            [material.materialImage, material.locationImage].filter(
              (key): key is string => !!key,
            ),
          ),
        ),
      ),
    ];
  }

  @RequirePermission('documents:read')
  @Get()
  @Header('Cache-Control', 'private, no-store')
  async read(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Req() { user }: ActorRequest,
  ) {
    await this.assertAccess(projectId, user, 'read');
    const [row] = await this.db.query<{
      spaces: SaveMaterialPaletteDto['spaces'] | string;
    }>(
      'SELECT spaces FROM project_material_palettes WHERE project_id = :projectId',
      { replacements: { projectId }, type: QueryTypes.SELECT },
    );
    const spaces =
      typeof row?.spaces === 'string'
        ? (JSON.parse(row.spaces) as SaveMaterialPaletteDto['spaces'])
        : (row?.spaces ?? []);
    const images = Object.fromEntries(
      this.imageKeys(spaces).map((key) => [
        key,
        signFileReference(`private-file://${key}`),
      ]),
    );
    return { spaces, images };
  }

  @RequirePermission('documents:update')
  @Put()
  async save(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Req() { user }: ActorRequest,
    @Body() { spaces }: SaveMaterialPaletteDto,
  ) {
    await this.assertAccess(projectId, user, 'update');
    if (
      spaces.reduce((count, space) => count + space.materials.length, 0) > 120
    ) {
      throw new BadRequestException(
        'A palette can contain up to 120 materials.',
      );
    }
    const keys = this.imageKeys(spaces);
    if (keys.length) {
      const images = await this.db.query(
        'SELECT storage_key FROM project_material_palette_images WHERE project_id = :projectId AND storage_key IN (:keys)',
        { replacements: { projectId, keys }, type: QueryTypes.SELECT },
      );
      if (images.length !== keys.length) {
        throw new BadRequestException(
          'Select images uploaded to this project palette.',
        );
      }
    }
    await this.db.query(
      `INSERT INTO project_material_palettes (project_id, spaces) VALUES (:projectId, :spaces)
       ON DUPLICATE KEY UPDATE spaces = :spaces`,
      { replacements: { projectId, spaces: JSON.stringify(spaces) } },
    );
    return { spaces };
  }

  @RequirePermission('documents:update')
  @Post('images')
  @UseGuards(UploadRateGuard)
  @UseInterceptors(DiskUploadInterceptor)
  async upload(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Req() { user }: ActorRequest,
    @UploadedFile() file: Express.Multer.File,
  ) {
    await this.assertAccess(projectId, user, 'update');
    if (!file || !/^image\/(jpeg|png|gif|webp)$/.test(file.mimetype)) {
      throw new BadRequestException('Upload a JPEG, PNG, GIF, or WebP image.');
    }
    const { filename } = await this.cdn.uploadFile(file);
    await this.db.query(
      'INSERT INTO project_material_palette_images (storage_key, project_id) VALUES (:filename, :projectId)',
      { replacements: { filename, projectId } },
    );
    return {
      key: filename,
      url: signFileReference(`private-file://${filename}`),
    };
  }
}
