import { Module } from '@nestjs/common';
import { ApprovalPolicyService } from './approval-policy.service';

@Module({
  providers: [ApprovalPolicyService],
  exports: [ApprovalPolicyService],
})
export class ApprovalPolicyModule {}
