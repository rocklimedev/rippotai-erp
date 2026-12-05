import type { ExecutionContext } from '@nestjs/common';
import type { Sequelize } from 'sequelize-typescript';
import { PERMISSION_KEY } from '@/common/decorator/require-permission.decorator';
import { ApprovalDecisionGuard } from './approval-decision.guard';
import { ApprovalPolicyService } from './approval-policy.service';
import { DocFlowService } from './doc-flow.service';
import { docType } from './doc-registry';

const alice = { id: 'alice', roleId: 'lead' };
const bob = { id: 'bob', roleId: 'lead' };
const admin = { id: 'admin', roleId: 'admin', roleName: 'ADMIN' };

describe('approval assignments', () => {
  const query = jest.fn();
  const policy = new ApprovalPolicyService({ query } as unknown as Sequelize);
  const guard = new ApprovalDecisionGuard(policy);

  function context(
    controller: string,
    permission: string,
    user: typeof alice,
    body = {},
  ) {
    const handler = () => undefined;
    Reflect.defineMetadata(PERMISSION_KEY, permission, handler);
    return {
      getType: () => 'http',
      getClass: () => ({ name: controller }),
      getHandler: () => handler,
      switchToHttp: () => ({
        getRequest: () => ({ method: 'PATCH', body, user }),
      }),
    } as unknown as ExecutionContext;
  }

  it('blocks approval without an assignment, including for administrators', async () => {
    query.mockResolvedValue([]);
    await expect(policy.assertDecision(admin, 'boq')).rejects.toThrow(
      'assigned approver',
    );
  });

  it('allows an assigned role and optionally limits it to a specific current member', async () => {
    query.mockResolvedValue([{ role_id: 'lead', user_id: null }]);
    await expect(policy.mayDecide(bob, 'boq')).resolves.toBe(true);
    query.mockResolvedValue([{ role_id: 'lead', user_id: 'alice' }]);
    await expect(policy.mayDecide(alice, 'boq')).resolves.toBe(true);
    await expect(policy.mayDecide(bob, 'boq')).resolves.toBe(false);
    await expect(
      policy.mayDecide({ ...alice, roleId: 'other' }, 'boq'),
    ).resolves.toBe(false);
  });

  it('guards legacy approval actions and approval through a status update', async () => {
    query.mockResolvedValue([{ role_id: 'lead', user_id: 'alice' }]);
    await expect(
      guard.canActivate(
        context('DrawingsController', 'documents:approve', bob),
      ),
    ).rejects.toThrow('assigned approver');
    expect(query).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({ replacements: { type: 'drawing', id: '' } }),
    );
    await expect(
      guard.canActivate(
        context(
          'ProcurementQuotationsController',
          'procurement-quotations:update',
          bob,
          { status: 'APPROVED' },
        ),
      ),
    ).rejects.toThrow('assigned approver');
    await expect(
      guard.canActivate(
        context(
          'ProcurementQuotationsController',
          'procurement-quotations:update',
          bob,
          { status: 'SUBMITTED' },
        ),
      ),
    ).resolves.toBe(true);
  });

  it.each(['document', 'drawing'])('denies review of a restricted %s even with an assignment', async (type) => {
    const recordQuery = jest.fn().mockResolvedValue([{ document_type_id: 'restricted-type' }]);
    const assigned = { mayDecide: jest.fn().mockResolvedValue(true) };
    const flow = new DocFlowService(
      { query: recordQuery } as unknown as Sequelize,
      null!,
      assigned as unknown as ApprovalPolicyService,
      null!,
      null!,
      null!,
    );
    const restricted = { ...admin, document_type_access: { 'restricted-type': 'none' as const } };

    await expect(flow.canReview(restricted, docType(type)!, 'record')).resolves.toBe(false);
    await expect(flow.canReview(admin, docType(type)!, 'record')).resolves.toBe(true);
  });
});
