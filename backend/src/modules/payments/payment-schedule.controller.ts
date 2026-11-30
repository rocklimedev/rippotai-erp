import { downloadDisposition } from '@/common/download-name';
import type { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import { PaymentSchedulePdfService } from './payment-schedule-pdf.service';
import { RequirePermission } from '@/common/decorator/require-permission.decorator';
import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  Header,
  Req,
  StreamableFile,
} from '@nestjs/common';
import { PaymentSchedulesService } from './payment-schedule.service';
import { CreatePaymentScheduleDto } from './dto/create-payment-schedule.dto';
import { UpdatePaymentScheduleDto } from './dto/update-payment-schedule.dto';
import { CreateMilestoneDto } from './dto/create-milestone.dto';
import { UpdateMilestoneDto } from './dto/update-milestone.dto';

@Controller('payment-schedules')
export class PaymentSchedulesController {
  constructor(
    private readonly service: PaymentSchedulesService,
    private readonly pdf: PaymentSchedulePdfService,
  ) {}

  @RequirePermission('payment-schedules:create')
  @Post()
  create(@Body() dto: CreatePaymentScheduleDto) {
    return this.service.create(dto);
  }

  @RequirePermission('payment-schedules:read')
  @Get()
  findAll(@Query('projectId') projectId?: string) {
    return this.service.findAll(projectId);
  }

  @RequirePermission('payment-schedules:read')
  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id);
  }

  @RequirePermission('payment-schedules:read')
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

  @RequirePermission('payment-schedules:update')
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePaymentScheduleDto,
  ) {
    return this.service.update(id, dto);
  }

  @RequirePermission('payment-schedules:delete')
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.remove(id);
  }

  // ---------- Milestones ----------

  @RequirePermission('payment-schedules:create')
  @Post(':id/milestones')
  addMilestone(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateMilestoneDto,
  ) {
    return this.service.addMilestone(id, dto);
  }

  @RequirePermission('payment-schedules:read')
  @Get(':id/milestones')
  findMilestones(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findMilestones(id);
  }

  @RequirePermission('payment-schedules:read')
  @Get(':id/milestones/:milestoneId')
  findMilestone(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('milestoneId', ParseUUIDPipe) milestoneId: string,
  ) {
    return this.service.findMilestone(id, milestoneId);
  }

  @RequirePermission('payment-schedules:update')
  @Patch(':id/milestones/:milestoneId')
  updateMilestone(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('milestoneId', ParseUUIDPipe) milestoneId: string,
    @Body() dto: UpdateMilestoneDto,
  ) {
    return this.service.updateMilestone(id, milestoneId, dto);
  }

  @RequirePermission('payment-schedules:delete')
  @Delete(':id/milestones/:milestoneId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeMilestone(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('milestoneId', ParseUUIDPipe) milestoneId: string,
  ) {
    return this.service.removeMilestone(id, milestoneId);
  }
}
