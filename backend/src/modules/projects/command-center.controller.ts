import { RequirePermission } from '@/common/decorator/require-permission.decorator';
import { hiddenDocumentTypes } from '@/common/security/document-type-access';
import type { DocumentTypeActor } from '@/common/security/document-type-access';
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '@/common/guards/jwt-auth-guard';
import { DiskUploadInterceptor, UploadRateGuard } from '../cdn/upload-security';
// Adjust to your actual guard — every route here assumes an authenticated
// req.user shaped like ActorContext (id, email, role, isAdmin).

import { ActorContext, CommandCenterService } from './command-center.service';
import {
  ActivityQueryDto,
  ApproveGateDto,
  CompleteTaskDto,
  PortfolioQueryDto,
  ReviewDocumentDto,
  UploadDocumentDto,
} from './dto/command-center.dto';

interface AuthedRequest {
  user: DocumentTypeActor & {
    id: string;
    email: string;
    role: string;
    roleName?: string;
    permissions?: string[];
    isAdmin?: boolean;
    name?: string;
  };
  ip?: string;
  headers: Record<string, string | string[] | undefined>;
}

@ApiTags('Command Center')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('command-center')
export class CommandCenterController {
  constructor(private readonly commandCenterService: CommandCenterService) {}

  @RequirePermission('command-center:refresh')
  @Post('refresh')
  refresh() {
    return this.commandCenterService.refresh();
  }

  private actorFrom(req: AuthedRequest): ActorContext {
    return {
      id: req.user.id,
      email: req.user.email,
      role: req.user.roleName ?? req.user.role,
      permissions: req.user.permissions ?? [],
      document_type_access: req.user.document_type_access,
      isAdmin: req.user.permissions?.includes('documents:approve'),
      name: req.user.name,
      ip: req.ip ?? null,
      userAgent: (req.headers['user-agent'] as string) ?? null,
    };
  }

  @RequirePermission('command-center:read')
  @Get('kpis')
  getKpis() {
    return this.commandCenterService.getKpis();
  }

  @RequirePermission('command-center:read')
  @Get('portfolio')
  getPortfolio(@Query() query: PortfolioQueryDto) {
    return this.commandCenterService.getPortfolio(query);
  }

  @RequirePermission('command-center:read')
  @Get('projects/:projectId/phases')
  getProjectPhases(@Param('projectId') projectId: string) {
    return this.commandCenterService.getProjectPhases(projectId);
  }

  @RequirePermission('command-center:read')
  @Get('projects/:projectId/phases/:phaseId')
  getPhaseDetail(
    @Param('projectId') projectId: string,
    @Param('phaseId') phaseId: string,
    @Req() req?: AuthedRequest,
  ) {
    return this.commandCenterService.getPhaseDetail(
      projectId,
      phaseId,
      hiddenDocumentTypes(req?.user),
    );
  }

  @RequirePermission('command-center:read')
  @Get('actions')
  getActionRequired() {
    return this.commandCenterService.getActionRequired();
  }

  @RequirePermission('command-center:read')
  @Get('documents')
  getDocumentControl(@Req() req?: AuthedRequest) {
    return this.commandCenterService.getDocumentControl(
      hiddenDocumentTypes(req?.user),
    );
  }

  @RequirePermission('command-center:upload')
  @Post('projects/:projectId/documents/upload')
  @ApiConsumes('multipart/form-data')
  @UseGuards(UploadRateGuard)
  @UseInterceptors(DiskUploadInterceptor)
  uploadDocument(
    @Param('projectId') projectId: string,
    @Body() dto: UploadDocumentDto,
    @UploadedFile() file: Express.Multer.File,
    @Req() req: AuthedRequest,
  ) {
    return this.commandCenterService.uploadDocument(
      projectId,
      dto,
      file,
      this.actorFrom(req),
    );
  }

  @RequirePermission('command-center:review')
  @Post('documents/:documentId/review')
  reviewDocument(
    @Param('documentId') documentId: string,
    @Body() dto: ReviewDocumentDto,
    @Req() req: AuthedRequest,
  ) {
    return this.commandCenterService.reviewDocument(
      documentId,
      dto,
      this.actorFrom(req),
    );
  }

  @RequirePermission('command-center:read')
  @Get('tasks')
  getTaskQc() {
    return this.commandCenterService.getTaskQc();
  }

  @RequirePermission('command-center:complete')
  @Post('projects/:projectId/tasks/:taskDefinitionId/complete')
  completeTask(
    @Param('projectId') projectId: string,
    @Param('taskDefinitionId') taskDefinitionId: string,
    @Body() dto: CompleteTaskDto,
    @Req() req: AuthedRequest,
  ) {
    return this.commandCenterService.completeTask(
      projectId,
      taskDefinitionId,
      dto,
      this.actorFrom(req),
    );
  }

  @RequirePermission('command-center:approve')
  @Post('projects/:projectId/phases/:phaseId/approve-gate')
  approveGate(
    @Param('projectId') projectId: string,
    @Param('phaseId') phaseId: string,
    @Body() dto: ApproveGateDto,
    @Req() req: AuthedRequest,
  ) {
    return this.commandCenterService.approveGate(
      projectId,
      phaseId,
      dto,
      this.actorFrom(req),
    );
  }

  @RequirePermission('command-center:read')
  @Get('commercial')
  getCommercial() {
    return this.commandCenterService.getCommercial();
  }

  @RequirePermission('command-center:read')
  @Get('team-workload')
  getTeamWorkload() {
    return this.commandCenterService.getTeamWorkload();
  }

  @RequirePermission('command-center:read')
  @Get('activity')
  getActivity(@Query() query: ActivityQueryDto) {
    return this.commandCenterService.getActivity(
      query.limit,
      query.entityType,
      query.entityId,
    );
  }
}
