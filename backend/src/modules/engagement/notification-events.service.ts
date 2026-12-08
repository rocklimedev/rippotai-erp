import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectConnection } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { NotificationType } from '@/common/enums';
import { NotificationBroadcastService } from './notification-broadcast.service';
import { notificationLeadStageLabel, notificationStatusLabel } from './notification-labels';

const WORKFLOW_STATUS = new Set([
  'submitted',
  'pending approval',
  'pending review',
  'awaiting approval',
  'for review',
  'approved',
  'rejected',
  'returned',
  'revision requested',
  'for construction',
]);

// Observe committed workflow transitions from services without direct alerts.
@Injectable()
export class NotificationEventsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationEventsService.name);
  constructor(
    @InjectConnection() private readonly db: Sequelize,
    private readonly broadcast: NotificationBroadcastService,
  ) {}

  onModuleInit() {
    const sources = [
      {
        model: 'ProjectBrief',
        entity: 'brief',
        label: 'Client Brief',
        updated: NotificationType.BRIEF_UPDATED,
      },
      {
        model: 'SiteRecce',
        entity: 'site_recce',
        label: 'Site Recce',
        updated: NotificationType.SITE_RECCE_UPDATED,
      },
      {
        model: 'Lead',
        entity: 'lead',
        label: 'Lead',
        created: NotificationType.LEAD_CREATED,
        updated: NotificationType.LEAD_UPDATED,
      },
      {
        model: 'Drawing',
        entity: 'drawing',
        label: 'Drawing',
        updated: NotificationType.SYSTEM,
      },
      {
        model: 'Document',
        entity: 'document',
        label: 'Document',
        updated: NotificationType.SYSTEM,
      },
      {
        model: 'BudgetEstimate',
        entity: 'business_proposal',
        label: 'Business Proposal',
        updated: NotificationType.SYSTEM,
      },
      {
        model: 'PlanOfAction',
        entity: 'plan_of_action',
        label: 'Plan of Action',
        updated: NotificationType.SYSTEM,
      },
      {
        model: 'ScopeOfWork',
        entity: 'scope_of_work',
        label: 'Scope of Work',
        updated: NotificationType.SYSTEM,
      },
    ];
    for (const source of sources) {
      const model = this.db.models[source.model];
      if (!model) continue;
      for (const event of ['afterCreate', 'afterUpdate'] as const) {
        model.addHook(
          event,
          'committed-notification',
          async (record: any, options: any) => {
            const stageChanged =
              event === 'afterUpdate' &&
              source.model === 'Lead' &&
              record.changed('stage');
            const statusChanged =
              event === 'afterUpdate' &&
              record.changed('status') &&
              WORKFLOW_STATUS.has(
                String(record.status).trim().toLowerCase().replace(/[_-]+/g, ' '),
              );
            if (event === 'afterUpdate' && !stageChanged && !statusChanged) return;
            const type = stageChanged
              ? NotificationType.LEAD_STAGE_CHANGED
              : event === 'afterCreate'
                ? source.created
                : source.updated;
            if (!type) return;
            const name =
              record.title ||
              record.dealName ||
              record.name ||
              record.project_name ||
              source.label;
            const action = event === 'afterCreate' ? 'created' : 'updated';
            const movement = stageChanged ? notificationLeadStageLabel(record.stage) : '';
            const status = statusChanged ? notificationStatusLabel(record.status) : '';
            const payload = {
              excludedUserId:
                record.updated_by ||
                record.created_by ||
                record.uploadedBy ||
                undefined,
              type,
              entity_type: source.entity,
              entity_id: record.id,
              title: `${source.label} ${stageChanged ? 'stage changed' : statusChanged ? 'status changed' : action}`,
              message: `${name}${movement ? ` moved to ${movement}` : status ? ` is now ${status}` : ` was ${action}`}.`,
            };
            const send = async () => {
              try {
                await this.broadcast.broadcast(payload);
              } catch (error) {
                this.logger.error(
                  `Notification failed for ${source.model} ${record.id}: ${error.message}`,
                );
              }
            };
            if (options.transaction) options.transaction.afterCommit(send);
            else await send();
          },
        );
      }
    }
  }
}
