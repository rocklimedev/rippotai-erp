import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { RequirePermission } from '@/common/decorator/require-permission.decorator';
import { DocFlowService } from './doc-flow.service';
import { RecordContextService } from './record-context.service';
import { ApprovalsService } from './approvals.service';
import type { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';

// Every staff role holds documents:read; the service additionally enforces
// the document type's own access part and configured approver assignment.
@Controller('document-reviews')
export class DocumentReviewsController {
  constructor(
    private readonly flow: DocFlowService,
    private readonly records: RecordContextService,
    private readonly approvals: ApprovalsService,
  ) {}

  @RequirePermission('documents:read')
  @Get('submissions')
  submissions(@Req() { user }: { user: CurrentUserPayload }) {
    return this.approvals.submissions(user);
  }

  @RequirePermission('documents:read')
  @Get('comments/:type/:id')
  comments(
    @Req() req: any,
    @Param('type') type: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.flow.listComments(req.user, type, id);
  }

  @RequirePermission('documents:read')
  @Post('comments/:type/:id')
  comment(
    @Req() req: any,
    @Param('type') type: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body('comment') comment: unknown,
    @Body('parent_id') parentId?: unknown,
  ) {
    return this.flow.addComment(req.user, type, id, comment, parentId);
  }

  @RequirePermission('documents:read')
  @Get()
  list(
    @Req() req: any,
    @Query('entity_type') type: string,
    @Query('entity_id') entityId: string,
  ) {
    return this.flow.listReviews(req.user, type, entityId);
  }

  @RequirePermission('documents:read')
  @Get('meta')
  meta(@Req() req: any, @Query('entity_type') type: string) {
    return this.flow.meta(req.user, type);
  }

  @RequirePermission('documents:read')
  @Get('rows')
  rows(@Req() req: any, @Query('entity_type') type: string) {
    return this.flow.rows(req.user, type);
  }

  // Status, project, linked records and uploaded file versions of one document.
  @RequirePermission('documents:read')
  @Get('context')
  context(
    @Req() req: any,
    @Query('entity_type') type: string,
    @Query('entity_id') entityId: string,
  ) {
    return this.records.context(req.user, type, entityId);
  }

  @RequirePermission('documents:read')
  @Get('capabilities')
  capabilities(
    @Req() req: any,
    @Query('entity_type') type: string,
    @Query('entity_id') id?: string,
  ) {
    return this.flow.capabilities(req.user, type, id);
  }

  @RequirePermission('documents:read')
  @Get('existing')
  existing(
    @Req() req: any,
    @Query('entity_type') type: string,
    @Query('project_id') projectId: string,
  ) {
    return this.flow.existing(req.user, type, projectId);
  }

  @RequirePermission('documents:read')
  @Get('revisions/:id')
  revision(
    @Req() req: any,
    @Param('id') id: string,
    @Query('entity_type') type: string,
  ) {
    return this.flow.revision(req.user, type, id);
  }

  // Make an earlier revision current again (needs edit access to the document type).
  @RequirePermission('documents:read')
  @Post('revisions/:id/restore')
  restore(
    @Req() req: any,
    @Param('id') id: string,
    @Query('entity_type') type: string,
  ) {
    return this.flow.restore(req.user, type, id);
  }

  @RequirePermission('documents:read')
  @Post('submit/:type/:id')
  submit(
    @Req() req: any,
    @Param('type') type: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.flow.submitForReview(req.user, type, id);
  }

  @RequirePermission('documents:read')
  @Post('drawing/:id/revisions/:revisionId/redlines')
  saveRedlines(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('revisionId', ParseUUIDPipe) revisionId: string,
    @Req() { user }: { user: CurrentUserPayload },
    @Body('strokes') strokes: unknown,
  ) {
    return this.flow.saveDrawingRedlines(user, id, revisionId, strokes);
  }

  @RequirePermission('documents:read')
  @Post()
  review(@Req() req: any, @Body() body: any) {
    return this.flow.review(req.user, body ?? {});
  }
}

/** Project Overview "Recent activity": latest document, review, upload and project events. */
@Controller('projects')
export class ProjectRecentActivityController {
  constructor(private readonly records: RecordContextService) {}

  @RequirePermission('projects:read')
  @Get(':id/recent-activity')
  recentActivity(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) projectId: string,
    @Query('limit') limit?: string,
  ) {
    return this.records.recentActivity(req.user, projectId, Number(limit) || 8);
  }
}
