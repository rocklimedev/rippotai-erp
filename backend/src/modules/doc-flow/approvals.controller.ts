import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Put,
  Req,
  BadRequestException,
} from '@nestjs/common';
import { RequirePermission } from '@/common/decorator/require-permission.decorator';
import type { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import { ApprovalsService } from './approvals.service';
import {
  ApprovalPolicyService,
  hasApprovalRole,
} from './approval-policy.service';

@Controller('approval-queue')
export class ApprovalQueueController {
  constructor(
    private readonly approvals: ApprovalsService,
    private readonly policy: ApprovalPolicyService,
  ) {}

  @RequirePermission('role-permissions:assign')
  @Get()
  async queue(@Req() req: any) {
    const [settings, pending] = await Promise.all([
      this.policy.settings(),
      this.approvals.pending(req.user, true),
    ]);
    return { ...settings, pending };
  }

  @RequirePermission('role-permissions:assign')
  @Put('rules/:type')
  async set(@Param('type') type: string, @Body() body: unknown) {
    if (!body || typeof body !== 'object')
      throw new BadRequestException('An approver rule is required.');
    const { role_id, user_id, entity_id } = body as Record<string, unknown>;
    if (
      (role_id !== null && typeof role_id !== 'string') ||
      (user_id !== null && typeof user_id !== 'string')
    )
      throw new BadRequestException('Invalid approver assignment.');
    if (
      entity_id !== undefined &&
      (typeof entity_id !== 'string' || !/^[a-z0-9-]{1,36}$/i.test(entity_id))
    )
      throw new BadRequestException('Invalid document ID.');
    await this.policy.set(type, role_id, user_id, entity_id);
    return { saved: true };
  }
}

// My approvals lists documents awaiting a decision from the current user.
@Controller('document-reviews/pending')
export class DocumentApprovalsController {
  constructor(private readonly approvals: ApprovalsService) {}

  private assertAccess(user: CurrentUserPayload) {
    if (!hasApprovalRole(user?.roleName))
      throw new ForbiddenException('Approvals is unavailable for this role');
  }

  @RequirePermission('documents:read')
  @Get()
  pending(@Req() { user }: { user: CurrentUserPayload }) {
    this.assertAccess(user);
    return this.approvals.pending(user);
  }

  @RequirePermission('documents:read')
  @Get('count')
  count(@Req() { user }: { user: CurrentUserPayload }) {
    this.assertAccess(user);
    return this.approvals.count(user);
  }
}
