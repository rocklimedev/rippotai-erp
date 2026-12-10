import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { ConditionEvaluator } from './condition-evaluator.interface';
import { GateConditionType } from '@/common/enums/gates.enum';
import { GateConditionResult } from '../../../common/interfaces/gate-condition-result.interface';
import { GateCondition } from '@/modules/gates/models/gate-condition.model';
import { PaymentSchedule } from '@/modules/payments/models/payment-schedule.model';
import { PaymentScheduleMilestone } from '@/modules/payments/models/payment-schedule-milestone.model';

@Injectable()
export class PaymentMilestonePaidEvaluator implements ConditionEvaluator {
  readonly type = GateConditionType.PAYMENT_MILESTONE_PAID;

  constructor(
    @InjectModel(PaymentSchedule)
    private readonly scheduleModel: typeof PaymentSchedule,
    @InjectModel(PaymentScheduleMilestone)
    private readonly milestoneModel: typeof PaymentScheduleMilestone,
    @InjectConnection() private readonly sequelize: Sequelize,
  ) {}

  async evaluate(
    projectId: string,
    condition: GateCondition,
  ): Promise<GateConditionResult> {
    const milestoneCode: string = condition.params?.milestoneCode;

    const schedules = await this.scheduleModel.findAll({
      where: { projectId, status: ['ACTIVE', 'COMPLETED'] },
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: 1,
    });
    const scheduleIds = schedules.map((s) => s.id);

    if (scheduleIds.length === 0) {
      return this.result(
        condition,
        false,
        'No payment schedule exists for this project yet.',
      );
    }

    const milestone = await this.milestoneModel.findOne({
      where: { paymentScheduleId: scheduleIds, milestoneCode },
      order: [['updatedAt', 'DESC']],
    });

    if (!milestone) {
      // Legacy schedules may use generic milestone codes. For Phase 01, full
      // coverage of every scheduled instalment also satisfies the payment gate.
      if (milestoneCode === 'PHASE_01' && await this.isSchedulePaid(projectId, scheduleIds[0])) {
        return this.result(
          condition,
          true,
          'Every milestone on the active payment schedule is fully covered.',
        );
      }
      return this.result(
        condition,
        false,
        `The active payment schedule has no milestone coded "${milestoneCode}". Set that code on the matching instalment.`,
      );
    }

    if (milestone.status === 'PAID') {
      const paidDate = milestone.paidAt?.toISOString().slice(0, 10);
      return this.result(
        condition,
        true,
        `Milestone "${milestoneCode}" is PAID${paidDate ? ` (paid ${paidDate})` : ''}.`,
      );
    }

    // Compare the linked receipts with the scheduled amount independently of
    // the milestone's paidAmount, which may already reflect those receipts.
    const [receipts] = await this.sequelize.query<{ received: string; covered: number }>(
      `SELECT COALESCE(SUM(amount), 0) AS received,
              COALESCE(SUM(amount), 0) >= CAST(:scheduled AS DECIMAL(15, 2)) AS covered
         FROM client_collections
        WHERE project_id = :projectId
          AND payment_schedule_milestone_id = :milestoneId
          AND deleted_at IS NULL`,
      {
        replacements: { projectId, milestoneId: milestone.id, scheduled: milestone.amount },
        type: QueryTypes.SELECT,
      },
    );
    const passed = Number(milestone.amount) > 0 && Number(receipts.covered) === 1;
    return this.result(
      condition,
      passed,
      passed
        ? `Recorded collections cover milestone "${milestoneCode}".`
        : `Milestone "${milestoneCode}" is ${milestone.status}. Linked collections total ₹${receipts.received} of ₹${milestone.amount} scheduled.`,
    );
  }

  private async isSchedulePaid(projectId: string, scheduleId: string): Promise<boolean> {
    const [schedule] = await this.sequelize.query<{ total: number; uncovered: number }>(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN m.status = 'PAID'
                        OR (m.amount > 0 AND COALESCE(r.received, 0) >= m.amount)
                       THEN 0 ELSE 1 END) AS uncovered
         FROM payment_schedule_milestones m
         LEFT JOIN (
           SELECT payment_schedule_milestone_id, SUM(amount) AS received
             FROM client_collections
            WHERE project_id = :projectId AND deleted_at IS NULL
            GROUP BY payment_schedule_milestone_id
         ) r ON r.payment_schedule_milestone_id = m.id
        WHERE m.payment_schedule_id = :scheduleId`,
      { replacements: { projectId, scheduleId }, type: QueryTypes.SELECT },
    );
    return Number(schedule.total) > 0 && Number(schedule.uncovered) === 0;
  }

  private result(
    condition: GateCondition,
    passed: boolean,
    detail: string,
  ): GateConditionResult {
    return {
      conditionId: condition.id,
      type: this.type,
      label: condition.label,
      optional: condition.optional,
      passed,
      detail,
    };
  }
}
