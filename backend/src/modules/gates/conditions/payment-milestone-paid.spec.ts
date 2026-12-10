import { GateCondition } from '../models/gate-condition.model';
import { PaymentMilestonePaidEvaluator } from './payment-milestone-paid.evaluator';

describe('payment milestone gate', () => {
  const condition = { params: { milestoneCode: 'PHASE_01' } } as GateCondition;

  function fixture(rows: object[], milestone: object | null = null) {
    const query = jest.fn().mockResolvedValue(rows);
    const evaluator = new PaymentMilestonePaidEvaluator(
      { findAll: jest.fn().mockResolvedValue([{ id: 'schedule' }]) } as any,
      { findOne: jest.fn().mockResolvedValue(milestone) } as any,
      { query } as any,
    );
    return { evaluator, query };
  }

  it.each([
    [{ total: 4, uncovered: 0 }, true],
    [{ total: 4, uncovered: 1 }, false],
    [{ total: 0, uncovered: null }, false],
  ])('checks legacy schedule coverage with %j', async (coverage, passed) => {
    const { evaluator, query } = fixture([coverage as object]);
    expect((await evaluator.evaluate('project', condition)).passed).toBe(passed);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('deleted_at IS NULL'), {
      replacements: { projectId: 'project', scheduleId: 'schedule' },
      type: 'SELECT',
    });
  });

  it('uses only receipts linked to the named milestone when it exists', async () => {
    const { evaluator, query } = fixture(
      [{ covered: 1, received: '250000.00' }],
      { id: 'milestone', status: 'PENDING', amount: '250000.00' },
    );
    expect((await evaluator.evaluate('project', condition)).passed).toBe(true);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('payment_schedule_milestone_id = :milestoneId'), {
      replacements: { projectId: 'project', milestoneId: 'milestone', scheduled: '250000.00' },
      type: 'SELECT',
    });
  });

  it('still requires the configured milestone for other gates', async () => {
    const { evaluator, query } = fixture([]);
    const token = { params: { milestoneCode: 'TOKEN' } } as GateCondition;
    expect((await evaluator.evaluate('project', token)).passed).toBe(false);
    expect(query).not.toHaveBeenCalled();
  });
});
