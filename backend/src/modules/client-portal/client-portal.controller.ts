import { AsyncExport } from '../exports/async-export.decorator';
import { RequirePermission } from '@/common/decorator/require-permission.decorator';
import { Public } from '@/common/decorator/public.decorator';
import {
  Body,
  Controller,
  Get,
  Headers,
  Header,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { JwtAuthGuard } from '@/common/guards/jwt-auth-guard';
import { CurrentUser } from '@/common/decorator/current-user.decorator';
import { downloadDisposition } from '@/common/download-name';
import { CdnService } from '../cdn/cdn.service';
import { UploadRateGuard } from '../cdn/upload-security';
import { ClientPortalService } from './client-portal.service';

/** Staff side: client magic links, handover package, and the signed-in client's home. */
@Controller()
@UseGuards(JwtAuthGuard)
export class ClientPortalController {
  constructor(private readonly svc: ClientPortalService) {}

  @RequirePermission('client-portal:create')
  @Post('client-links')
  create(
    @Body() dto: any,
    @CurrentUser() user: any,
    @Headers('origin') origin?: string,
  ) {
    return this.svc.createLink(dto, user, origin);
  }

  @RequirePermission('client-portal:create')
  @Post('client-links/document/:type/:id')
  @UseGuards(UploadRateGuard)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 20 * 1024 * 1024, files: 1, fields: 0 },
    }),
  )
  shareDocument(
    @Param('type') type: string,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: any,
    @Headers('origin') origin?: string,
  ) {
    return this.svc.createDocumentShare(type, id, file, user, origin);
  }

  @RequirePermission('client-portal:read')
  @Get('client-links')
  list(
    @Query('project_id') projectId?: string,
    @Headers('origin') origin?: string,
  ) {
    return this.svc.listLinks(projectId, origin);
  }

  @RequirePermission('client-portal:revoke')
  @Post('client-links/:id/revoke')
  revoke(@Param('id') id: string, @CurrentUser() user: any) {
    return this.svc.revokeLink(id, user);
  }

  @RequirePermission('client-portal:read')
  @Get('projects/:id/client-responses')
  responses(@Param('id') id: string) {
    return this.svc.responses(id);
  }

  @RequirePermission('client-portal:read')
  @Get('projects/:id/boq-approvals/:boqId')
  boqApprovalHistory(@Param('id', ParseUUIDPipe) id: string, @Param('boqId', ParseUUIDPipe) boqId: string) {
    return this.svc.boqApprovalHistory(id, boqId);
  }

  @RequirePermission('client-home:read-own')
  @Get('client-home')
  home(@CurrentUser() user: any, @Headers('origin') origin?: string) {
    return this.svc.clientHome(user, origin);
  }

  @RequirePermission('client-portal:read')
  @Get('projects/:id/handover-package-status')
  handoverStatus(@Param('id') id: string) {
    return this.svc.handoverStatus(id);
  }

  @AsyncExport('handover-prepare')
  @RequirePermission('client-portal:prepare')
  @Post('projects/:id/handover/prepare-package')
  prepare(@Param('id') id: string, @CurrentUser() user: any) {
    return this.svc.preparePackage(id, user);
  }

  @RequirePermission('client-portal:deliver')
  @Post('projects/:id/handover/deliver')
  deliver(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() user: any,
    @Headers('origin') origin?: string,
  ) {
    return this.svc.deliver(id, body, user, origin);
  }
}

/** Public, token-only endpoints used by /client/:token (no login). */
@Controller('public/client/:token')
export class PublicClientController {
  constructor(
    private readonly svc: ClientPortalService,
    private readonly cdn: CdnService,
  ) {}

  @RequirePermission('client-token:read')
  @Public()
  @Get()
  @Header('Cache-Control', 'private, no-store')
  landing(@Param('token') token: string) {
    return this.svc.publicLanding(token);
  }

  @RequirePermission('client-token:read')
  @Public()
  @Get('document/download')
  @Header('Cache-Control', 'private, no-store')
  async downloadDocument(@Param('token') token: string, @Res() res: Response) {
    const { filename, storage, mime } = await this.svc.publicDocument(token);
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Disposition', downloadDisposition(filename));
    try {
      await this.cdn.streamFile(storage, res);
    } catch (error) {
      if (
        (error as NodeJS.ErrnoException)?.code !== 'ENOENT' ||
        res.headersSent
      )
        throw error;
      res.removeHeader('Content-Disposition');
      throw new NotFoundException('Shared file not found.');
    }
  }

  @RequirePermission('client-token:read')
  @Public()
  @Get('boq/:boqId')
  @Header('Cache-Control', 'private, no-store')
  boq(@Param('token') token: string, @Param('boqId') boqId: string) {
    return this.svc.publicBoq(token, boqId);
  }

  @RequirePermission('client-token:approve')
  @Public()
  @Post('boq/:boqId/approve')
  approve(
    @Param('token') token: string,
    @Param('boqId') boqId: string,
    @Body() body: any,
  ) {
    return this.svc.publicBoqDecision(token, boqId, body);
  }

  @RequirePermission('client-token:read')
  @Public()
  @Get('handover')
  handover(@Param('token') token: string) {
    return this.svc.publicHandover(token);
  }

  @RequirePermission('client-token:accept')
  @Public()
  @Post('handover/accept')
  accept(@Param('token') token: string, @Body() body: any) {
    return this.svc.publicHandoverAccept(token, body);
  }

  @RequirePermission('client-token:create')
  @Public()
  @Post('handover/snag')
  snag(@Param('token') token: string, @Body() body: any) {
    return this.svc.publicSnag(token, body);
  }
}
