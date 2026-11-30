import { RequirePermission } from '@/common/decorator/require-permission.decorator';
import { downloadDisposition } from '@/common/download-name';
import { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';

import { FileInterceptor } from '@nestjs/platform-express';

import { SiteRecceService } from './reki.service';
import { SiteReccePdfService } from './reki-pdf.service';

import { CreateSiteRecceDto } from './dto/create-site-recce.dto';
import { UpdateSiteRecceDto } from './dto/update-site-recce.dto';

@Controller('site-recces')
export class SiteRecceController {
  constructor(
    private readonly siteRecceService: SiteRecceService,
    private readonly siteReccePdf: SiteReccePdfService,
  ) {}

  // ============================================================
  // CREATE
  // POST /site-recces
  // ============================================================

  @RequirePermission('site-recces:create')
  @Post()
  async create(@Body() dto: CreateSiteRecceDto, @Req() req: any) {
    const userId = req.user?.id ?? null;

    return this.siteRecceService.create(dto, userId);
  }

  // ============================================================
  // GET ALL
  // GET /site-recces
  // ============================================================

  @RequirePermission('site-recces:read')
  @Get()
  async findAll() {
    return this.siteRecceService.findAll();
  }

  // ============================================================
  // GET BY PROJECT
  // GET /site-recces/project/:projectId
  // ============================================================

  @RequirePermission('site-recces:read')
  @Get('project/:projectId')
  async findByProject(
    @Param('projectId', new ParseUUIDPipe())
    projectId: string,
  ) {
    return this.siteRecceService.findByProject(projectId);
  }

  // ============================================================
  // GET ONE
  // GET /site-recces/:id
  // ============================================================

  @RequirePermission('site-recces:read')
  @Get(':id')
  async findOne(
    @Param('id', new ParseUUIDPipe())
    id: string,
  ) {
    return this.siteRecceService.findOne(id);
  }

  @RequirePermission('site-recces:read')
  @Get(':id/download')
  @Header('Cache-Control', 'private, no-store')
  async download(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: { user: CurrentUserPayload },
  ) {
    const { bytes, filename } = await this.siteReccePdf.export(id, req.user);
    return new StreamableFile(bytes, {
      type: 'application/pdf',
      disposition: downloadDisposition(filename),
    });
  }

  // ============================================================
  // UPDATE
  // PATCH /site-recces/:id
  // ============================================================

  @RequirePermission('site-recces:update')
  @Patch(':id')
  async update(
    @Param('id', new ParseUUIDPipe())
    id: string,

    @Body() dto: UpdateSiteRecceDto,

    @Req() req: any,
  ) {
    const userId = req.user?.id ?? null;

    return this.siteRecceService.update(id, dto, userId);
  }

  // ============================================================
  // DELETE
  // DELETE /site-recces/:id
  // ============================================================

  @RequirePermission('site-recces:delete')
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id', new ParseUUIDPipe())
    id: string,
  ) {
    await this.siteRecceService.remove(id);
  }

  // ============================================================
  // RESTORE
  // POST /site-recces/:id/restore
  // ============================================================

  @RequirePermission('site-recces:restore')
  @Post(':id/restore')
  async restore(
    @Param('id', new ParseUUIDPipe())
    id: string,
  ) {
    return this.siteRecceService.restore(id);
  }

  // ============================================================
  // UPLOAD PHOTO
  //
  // POST
  // /site-recces/:siteRecceId/rooms/:roomId/photos
  //
  // multipart/form-data
  //
  // file
  // shot_number
  // standing_position
  // camera_direction
  // notes
  // ============================================================

  @RequirePermission('site-recces:upload')
  @Post(':siteRecceId/rooms/:roomId/photos')
  @UseInterceptors(FileInterceptor('file'))
  async uploadPhoto(
    @Param('siteRecceId', new ParseUUIDPipe())
    siteRecceId: string,

    @Param('roomId', new ParseUUIDPipe())
    roomId: string,

    @UploadedFile() file: Express.Multer.File,

    @Body('notes')
    notes?: string,
  ) {
    return this.siteRecceService.uploadAndCreatePhoto(
      siteRecceId,
      roomId,
      file,
      {
        notes,
      },
    );
  }

  // ============================================================
  // UPLOAD IMAGE ONLY
  //
  // POST /site-recces/upload
  //
  // Useful when frontend wants CDN URL first
  // and then sends the URL with the recce payload.
  // ============================================================

  @RequirePermission('site-recces:upload')
  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async uploadImage(
    @UploadedFile()
    file: Express.Multer.File,
  ) {
    return this.siteRecceService.uploadPhoto(file);
  }

  // ============================================================
  // REPLACE PHOTO
  //
  // PATCH
  // /site-recces/photos/:photoId
  //
  // Uploads new image to CDN,
  // deletes old CDN image,
  // updates database.
  // ============================================================

  @RequirePermission('site-recces:update')
  @Patch('photos/:photoId')
  @UseInterceptors(FileInterceptor('file'))
  async replacePhoto(
    @Param('photoId', new ParseUUIDPipe())
    photoId: string,

    @UploadedFile()
    file: Express.Multer.File,
  ) {
    return this.siteRecceService.replacePhoto(photoId, file);
  }

  // ============================================================
  // UPLOAD / REPLACE LAYOUT IMAGE
  //
  // PATCH
  // /site-recces/photos/:photoId/layout
  // ============================================================

  @RequirePermission('site-recces:upload')
  @Patch('photos/:photoId/layout')
  @UseInterceptors(FileInterceptor('file'))
  async uploadLayoutImage(
    @Param('photoId', new ParseUUIDPipe())
    photoId: string,

    @UploadedFile()
    file: Express.Multer.File,
  ) {
    return this.siteRecceService.uploadLayoutImage(photoId, file);
  }

  // ============================================================
  // DELETE PHOTO
  //
  // DELETE /site-recces/photos/:photoId
  //
  // Deletes:
  // 1. CDN photo
  // 2. CDN layout image
  // 3. Database record
  // ============================================================

  @RequirePermission('site-recces:delete')
  @Delete('photos/:photoId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removePhoto(
    @Param('photoId', new ParseUUIDPipe())
    photoId: string,
  ) {
    await this.siteRecceService.removePhoto(photoId);
  }
}
