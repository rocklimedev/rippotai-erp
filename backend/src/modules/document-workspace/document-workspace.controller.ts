import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { downloadDisposition } from '@/common/download-name';
import { CurrentUser } from '@/common/decorator/current-user.decorator';
import { RequirePermission } from '@/common/decorator/require-permission.decorator';
import { User } from '@/modules/users/models/user.model';
import { DocumentWorkspaceService } from './document-workspace.service';
import { WorkspaceTransitionDto } from './dto/workspace-transition.dto';

/*
 * One named controller per document type. Route paths and permission keys are
 * written as literals so the route-inventory audit (scripts/route-inventory.cjs)
 * can resolve them. Routes live under /workspaces/<resource>, which keeps them
 * apart from the existing /purchase-orders/:id/approve style endpoints.
 * Delivery challans have no approval chain, so they expose submit (dispatch) only.
 * Keep these permission keys in step with DOCUMENT_WORKSPACES in
 * document-workspace.config.ts; the controller spec checks they match.
 */
@Controller('workspaces/purchase-orders')
export class PurchaseOrderWorkspaceController {
  constructor(private readonly workspace: DocumentWorkspaceService) {}

  @RequirePermission('purchase-orders:read')
  @Get('summary')
  summary(@Query('project_id') projectId?: string) {
    return this.workspace.summary('purchase-order', projectId);
  }

  @RequirePermission('purchase-orders:read')
  @Get(':id')
  detail(@Param('id') id: string) {
    return this.workspace.detail('purchase-order', id);
  }

  @RequirePermission('purchase-orders:read')
  @Get(':id/activity')
  activity(@Param('id') id: string) {
    return this.workspace.activity('purchase-order', id);
  }

  @RequirePermission('purchase-orders:read')
  @Get(':id/revisions')
  revisions(@Param('id') id: string) {
    return this.workspace.revisions('purchase-order', id);
  }

  @RequirePermission('purchase-orders:read')
  @Get(':id/export/excel')
  async exportExcel(@Param('id') id: string, @Res() res: Response) {
    const { buffer, filename } = await this.workspace.exportExcel('purchase-order', id);
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': downloadDisposition(filename),
    });
    res.send(buffer);
  }

  @RequirePermission('purchase-orders:update')
  @Post(':id/submit')
  submit(
    @Param('id') id: string,
    @Body() dto: WorkspaceTransitionDto,
    @CurrentUser() user?: User,
  ) {
    return this.workspace.transition('purchase-order', id, 'submit', dto?.note, user?.id);
  }

  @RequirePermission('purchase-orders:approve')
  @Post(':id/approve')
  approve(
    @Param('id') id: string,
    @Body() dto: WorkspaceTransitionDto,
    @CurrentUser() user?: User,
  ) {
    return this.workspace.transition('purchase-order', id, 'approve', dto?.note, user?.id);
  }

  @RequirePermission('purchase-orders:approve')
  @Post(':id/return')
  returnForRevision(
    @Param('id') id: string,
    @Body() dto: WorkspaceTransitionDto,
    @CurrentUser() user?: User,
  ) {
    return this.workspace.transition('purchase-order', id, 'return', dto?.note, user?.id);
  }
}

@Controller('workspaces/work-orders')
export class WorkOrderWorkspaceController {
  constructor(private readonly workspace: DocumentWorkspaceService) {}

  @RequirePermission('work-orders:read')
  @Get('summary')
  summary(@Query('project_id') projectId?: string) {
    return this.workspace.summary('work-order', projectId);
  }

  @RequirePermission('work-orders:read')
  @Get(':id')
  detail(@Param('id') id: string) {
    return this.workspace.detail('work-order', id);
  }

  @RequirePermission('work-orders:read')
  @Get(':id/activity')
  activity(@Param('id') id: string) {
    return this.workspace.activity('work-order', id);
  }

  @RequirePermission('work-orders:read')
  @Get(':id/revisions')
  revisions(@Param('id') id: string) {
    return this.workspace.revisions('work-order', id);
  }

  @RequirePermission('work-orders:read')
  @Get(':id/export/excel')
  async exportExcel(@Param('id') id: string, @Res() res: Response) {
    const { buffer, filename } = await this.workspace.exportExcel('work-order', id);
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': downloadDisposition(filename),
    });
    res.send(buffer);
  }

  @RequirePermission('work-orders:update')
  @Post(':id/submit')
  submit(
    @Param('id') id: string,
    @Body() dto: WorkspaceTransitionDto,
    @CurrentUser() user?: User,
  ) {
    return this.workspace.transition('work-order', id, 'submit', dto?.note, user?.id);
  }

  @RequirePermission('work-orders:approve')
  @Post(':id/approve')
  approve(
    @Param('id') id: string,
    @Body() dto: WorkspaceTransitionDto,
    @CurrentUser() user?: User,
  ) {
    return this.workspace.transition('work-order', id, 'approve', dto?.note, user?.id);
  }

  @RequirePermission('work-orders:reject')
  @Post(':id/return')
  returnForRevision(
    @Param('id') id: string,
    @Body() dto: WorkspaceTransitionDto,
    @CurrentUser() user?: User,
  ) {
    return this.workspace.transition('work-order', id, 'return', dto?.note, user?.id);
  }
}

@Controller('workspaces/delivery-challans')
export class DeliveryChallanWorkspaceController {
  constructor(private readonly workspace: DocumentWorkspaceService) {}

  @RequirePermission('delivery-challans:read')
  @Get('summary')
  summary(@Query('project_id') projectId?: string) {
    return this.workspace.summary('delivery-challan', projectId);
  }

  @RequirePermission('delivery-challans:read')
  @Get(':id')
  detail(@Param('id') id: string) {
    return this.workspace.detail('delivery-challan', id);
  }

  @RequirePermission('delivery-challans:read')
  @Get(':id/activity')
  activity(@Param('id') id: string) {
    return this.workspace.activity('delivery-challan', id);
  }

  @RequirePermission('delivery-challans:read')
  @Get(':id/revisions')
  revisions(@Param('id') id: string) {
    return this.workspace.revisions('delivery-challan', id);
  }

  @RequirePermission('delivery-challans:read')
  @Get(':id/export/excel')
  async exportExcel(@Param('id') id: string, @Res() res: Response) {
    const { buffer, filename } = await this.workspace.exportExcel('delivery-challan', id);
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': downloadDisposition(filename),
    });
    res.send(buffer);
  }

  @RequirePermission('delivery-challans:update')
  @Post(':id/submit')
  submit(
    @Param('id') id: string,
    @Body() dto: WorkspaceTransitionDto,
    @CurrentUser() user?: User,
  ) {
    return this.workspace.transition('delivery-challan', id, 'submit', dto?.note, user?.id);
  }
}

@Controller('workspaces/procurement-quotations')
export class QuotationWorkspaceController {
  constructor(private readonly workspace: DocumentWorkspaceService) {}

  @RequirePermission('procurement-quotations:read')
  @Get('summary')
  summary(@Query('project_id') projectId?: string) {
    return this.workspace.summary('quotation', projectId);
  }

  @RequirePermission('procurement-quotations:read')
  @Get(':id')
  detail(@Param('id') id: string) {
    return this.workspace.detail('quotation', id);
  }

  @RequirePermission('procurement-quotations:read')
  @Get(':id/activity')
  activity(@Param('id') id: string) {
    return this.workspace.activity('quotation', id);
  }

  @RequirePermission('procurement-quotations:read')
  @Get(':id/revisions')
  revisions(@Param('id') id: string) {
    return this.workspace.revisions('quotation', id);
  }

  @RequirePermission('procurement-quotations:read')
  @Get(':id/export/excel')
  async exportExcel(@Param('id') id: string, @Res() res: Response) {
    const { buffer, filename } = await this.workspace.exportExcel('quotation', id);
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': downloadDisposition(filename),
    });
    res.send(buffer);
  }

  @RequirePermission('procurement-quotations:update')
  @Post(':id/submit')
  submit(
    @Param('id') id: string,
    @Body() dto: WorkspaceTransitionDto,
    @CurrentUser() user?: User,
  ) {
    return this.workspace.transition('quotation', id, 'submit', dto?.note, user?.id);
  }

  @RequirePermission('procurement-quotations:update')
  @Post(':id/approve')
  approve(
    @Param('id') id: string,
    @Body() dto: WorkspaceTransitionDto,
    @CurrentUser() user?: User,
  ) {
    return this.workspace.transition('quotation', id, 'approve', dto?.note, user?.id);
  }

  @RequirePermission('procurement-quotations:update')
  @Post(':id/return')
  returnForRevision(
    @Param('id') id: string,
    @Body() dto: WorkspaceTransitionDto,
    @CurrentUser() user?: User,
  ) {
    return this.workspace.transition('quotation', id, 'return', dto?.note, user?.id);
  }
}
