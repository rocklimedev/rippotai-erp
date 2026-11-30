import { RequirePermission } from '@/common/decorator/require-permission.decorator';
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
} from '@nestjs/common';
import type { Response } from 'express';
import { AsyncExport } from '../exports/async-export.decorator';
import { VisitStageService } from './visit-stage.service';
import {
  CreateVisitStageDto,
  UpdateVisitStageDto,
} from './dto/visit-stage.dto';

// TODO: add your AuthGuard / PermissionsGuard (admin-only for writes)
@Controller('architect/visit-stages')
export class VisitStageController {
  constructor(private readonly service: VisitStageService) {}

  @RequirePermission('architect-visit-stages:read')
  @Get()
  findAll(@Query('include_inactive') inc?: string) {
    return this.service.findAll(inc === 'true');
  }

  /** GET /architect/visit-stages/schedule.xlsx?projectId= — the visit schedule workbook. */
  @AsyncExport('architect-visit-schedule')
  @RequirePermission('architect-visit-stages:read')
  @Get('schedule.xlsx')
  async exportSchedule(
    @Query('projectId') projectId: string | undefined,
    @Res() res: Response,
  ) {
    const { buffer, projectName } = await this.service.exportSchedule(
      projectId || undefined,
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      downloadDisposition(
        projectDownloadName({
          project: projectName,
          document: 'Architect Visit Schedule',
          source: 'export.xlsx',
        }),
      ),
    );
    res.send(buffer);
  }

  @RequirePermission('architect-visit-stages:read')
  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id);
  }

  @RequirePermission('architect-visit-stages:create')
  @Post()
  create(@Body() dto: CreateVisitStageDto) {
    return this.service.create(dto);
  }

  @RequirePermission('architect-visit-stages:update')
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVisitStageDto,
  ) {
    return this.service.update(id, dto);
  }

  @RequirePermission('architect-visit-stages:delete')
  @Delete(':id')
  deactivate(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.deactivate(id);
  }
}
