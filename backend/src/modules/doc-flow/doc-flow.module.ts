import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { BoqModule } from '../boqs/boq.module';
import { DocumentsModule } from '../documents/document.module';
import { DrawingsModule } from '../documents/drawing.module';
import { CommandCenterCacheModule } from '../projects/command-center-cache.module';
import {
  ApprovalQueueController,
  DocumentApprovalsController,
} from './approvals.controller';
import { ApprovalPolicyModule } from './approval-policy.module';
import { ApprovalDecisionGuard } from './approval-decision.guard';
import { ApprovalsService } from './approvals.service';
import {
  DocumentReviewsController,
  ProjectRecentActivityController,
} from './doc-flow.controller';
import { RecordContextService } from './record-context.service';
import { DocFlowService } from './doc-flow.service';
import { DocumentSnapshotInterceptor } from './snapshot.interceptor';

@Module({
  imports: [BoqModule, DocumentsModule, DrawingsModule, ApprovalPolicyModule, CommandCenterCacheModule],
  controllers: [
    DocumentApprovalsController,
    ApprovalQueueController,
    DocumentReviewsController,
    ProjectRecentActivityController,
  ],
  providers: [
    DocFlowService,
    ApprovalsService,
    { provide: APP_GUARD, useClass: ApprovalDecisionGuard },
    RecordContextService,
    DocumentSnapshotInterceptor,
    { provide: APP_INTERCEPTOR, useExisting: DocumentSnapshotInterceptor },
  ],
  exports: [DocFlowService],
})
export class DocFlowModule {}
