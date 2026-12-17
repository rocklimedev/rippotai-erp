import { RequirePermission } from '@/common/decorator/require-permission.decorator';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { CdnService } from '../../cdn/cdn.service';
import {
  Body,
  BadRequestException,
  UploadedFile,
  UseInterceptors,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';

import type { Request } from 'express';
import type { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';

import { MaterialProcurementService } from '../services/material-procurement.service';

import { CreateMaterialProcurementDto } from '../dto/create-material-procurement.dto';

import { UpdateMaterialProcurementDto } from '../dto/update-material-procurement.dto';

const ProcurementImageUpload = FileInterceptor('file', {
  storage: memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

@Controller('material-procurement')
export class MaterialProcurementController {
  constructor(
    private readonly materialProcurementService: MaterialProcurementService,
    private readonly cdn: CdnService,
  ) {}

  @Post('images')
  @RequirePermission('material-procurement:create')
  @UseInterceptors(ProcurementImageUpload)
  uploadImage(@UploadedFile() file: Express.Multer.File) {
    return this.storeImage(file);
  }

  @Post(':id/images')
  @RequirePermission('material-procurement:update')
  @UseInterceptors(ProcurementImageUpload)
  uploadEditImage(@UploadedFile() file: Express.Multer.File) {
    return this.storeImage(file);
  }

  private storeImage(file: Express.Multer.File) {
    const bytes = file?.buffer;
    const jpeg = bytes?.subarray(0, 3).toString('hex') === 'ffd8ff';
    const png = bytes?.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
    const webp = bytes?.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
    const ext = jpeg ? 'jpg' : png ? 'png' : webp ? 'webp' : null;
    if (!ext || file.mimetype !== (jpeg ? 'image/jpeg' : 'image/' + ext))
      throw new BadRequestException('Choose a JPEG, PNG or WebP image');
    return this.cdn.uploadFile({ ...file, originalname: 'item.' + ext }, 'procurement');
  }

  @RequirePermission('material-procurement:create')
  @Post()
  async create(@Body() dto: CreateMaterialProcurementDto, @Req() req: Request) {
    const userId = (req as any).user?.id ?? undefined;

    return this.materialProcurementService.create(dto, userId);
  }

  @RequirePermission('material-procurement:read')
  @Get()
  async findAll(@Query('projectId') projectId?: string) {
    return this.materialProcurementService.findAll(projectId);
  }

  @RequirePermission('material-procurement:read')
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.materialProcurementService.findOne(id);
  }

  @RequirePermission('material-procurement:update')
  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateMaterialProcurementDto) {
    return this.materialProcurementService.update(id, dto);
  }

  @RequirePermission('material-procurement:submit')
  @Post(':id/submit')
  async submit(@Param('id') id: string, @Req() { user }: { user: CurrentUserPayload }) {
    return this.materialProcurementService.submit(id, user.id);
  }

  @RequirePermission('material-procurement:delete')
  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.materialProcurementService.remove(id);
  }
}
