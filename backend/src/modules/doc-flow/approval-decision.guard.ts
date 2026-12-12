import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { PERMISSION_KEY } from '@/common/decorator/require-permission.decorator';
import { ApprovalPolicyService } from './approval-policy.service';

const DECISION_TYPES: Record<string, string> = {
  'boq:approve': 'boq',
  'work-orders:approve': 'work-order',
  'work-orders:reject': 'work-order',
  'purchase-orders:approve': 'purchase-order',
  'procurement-sample-boards:approve': 'sample-board',
  'procurement-sample-boards:reject': 'sample-board',
  'procurement-rate-sheets:approve': 'material-rate-sheet',
  'procurement-rate-sheets:reject': 'material-rate-sheet',
  'procurement-estimates:approve': 'material-estimate',
  'procurement-estimates:reject': 'material-estimate',
  'plan-of-actions:publish': 'plan-of-action',
};

const WRITE_TYPES: Record<string, string> = {
  ProjectBriefsController: 'client-brief',
  ScopeOfWorkController: 'scope-of-work',
  PaymentSchedulesController: 'payment-schedule',
  PlanOfActionsController: 'plan-of-action',
  BudgetGuideController: 'budget-guide',
  BudgetEstimateController: 'budget-estimate',
  ProcurementQuotationsController: 'quotation',
  PurchaseOrderController: 'purchase-order',
  WorkOrdersController: 'work-order',
  DocumentsController: 'document',
  DrawingsController: 'drawing',
  QualityChecklistController: 'checklist',
  BoqController: 'boq',
};

const DECISION_STATES = new Set([
  'APPROVED',
  'FOR CONSTRUCTION',
  'SIGNED_OFF',
  'PUBLISHED',
  'ACCEPTED',
  'PASSED',
  'REJECTED',
  'FAILED',
]);

@Injectable()
export class ApprovalDecisionGuard implements CanActivate {
  constructor(private readonly policy: ApprovalPolicyService) {}

  async canActivate(context: ExecutionContext) {
    if (context.getType() !== 'http') return true;
    const req = context.switchToHttp().getRequest();
    if (!['POST', 'PUT', 'PATCH'].includes(req.method)) return true;
    const controller = context.getClass().name;
    const handler = context.getHandler();
    const permission = Reflect.getMetadata(PERMISSION_KEY, handler);
    let type = DECISION_TYPES[permission];
    if (permission === 'documents:approve')
      type = controller === 'DrawingsController' ? 'drawing' : 'document';
    if (
      !type &&
      DECISION_STATES.has(
        String(req.body?.status ?? '')
          .trim()
          .toUpperCase(),
      )
    )
      type = WRITE_TYPES[controller];
    if (type) {
      const id =
        req.params?.id ??
        (type === 'scope-of-work' && req.params?.projectId
          ? await this.policy.latestProjectRecord(type, req.params.projectId)
          : undefined);
      await this.policy.assertDecision(req.user ?? {}, type, id);
    }
    return true;
  }
}
