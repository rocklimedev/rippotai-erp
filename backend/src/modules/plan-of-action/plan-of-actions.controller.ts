import { downloadDisposition } from '@/common/download-name';
import type { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import { PlanOfActionPdfService } from './plan-of-action-pdf.service';
import { RequirePermission } from '@/common/decorator/require-permission.decorator';
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Req,
  StreamableFile,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { PlanOfActionsService } from './plan-of-actions.service';
import { CreatePlanOfActionDto } from './dto/create-plan-of-action.dto';
import { UpdatePlanOfActionDto } from './dto/update-plan-of-action.dto';
import { UpsertPhaseDto } from './dto/upsert-phase.dto';
import { ApplyTermsDto } from '../metas/dto/apply-terms.dto';

// Team endpoints are NOT duplicated here — use the shared team module:
//   GET/POST/PUT /team/PLAN_OF_ACTION/:planOfActionId
@Controller('plan-of-actions')
export class PlanOfActionsController {
  constructor(
    private readonly planOfActionsService: PlanOfActionsService,
    private readonly pdf: PlanOfActionPdfService,
  ) {}

  @RequirePermission('plan-of-actions:read')
  @Get()
  findAll(@Query('project_id') projectId?: string, @Query('view') view?: string) {
    if (projectId) {
      return this.planOfActionsService.findByProject(projectId);
    }

    return this.planOfActionsService.findAll(view === 'list');
  }

  @RequirePermission('plan-of-actions:create')
  @Post()
  create(@Body() dto: CreatePlanOfActionDto) {
    return this.planOfActionsService.create(dto);
  }

  @RequirePermission('plan-of-actions:read')
  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.planOfActionsService.findOne(id);
  }

  @RequirePermission('plan-of-actions:read')
  @Get(':id/download')
  @Header('Cache-Control', 'private, no-store')
  async download(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: { user: CurrentUserPayload },
  ) {
    const { bytes, filename } = await this.pdf.export(id, req.user);
    return new StreamableFile(bytes, {
      type: 'application/pdf',
      disposition: downloadDisposition(filename),
    });
  }

  @RequirePermission('plan-of-actions:update')
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePlanOfActionDto,
  ) {
    return this.planOfActionsService.update(id, dto);
  }

  @RequirePermission('plan-of-actions:delete')
  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.planOfActionsService.remove(id);
  }

  @RequirePermission('plan-of-actions:update')
  @Put(':id/phases')
  replacePhases(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() phases: UpsertPhaseDto[],
  ) {
    return this.planOfActionsService.replacePhases(id, phases);
  }

  @RequirePermission('plan-of-actions:update')
  @Put(':id/terms')
  applyTerms(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApplyTermsDto,
  ) {
    return this.planOfActionsService.applyTerms(id, dto);
  }

  @RequirePermission('plan-of-actions:publish')
  @Post(':id/publish')
  publish(@Param('id', ParseUUIDPipe) id: string) {
    return this.planOfActionsService.publish(id);
  }
}
