import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/sequelize';
import { Op, Sequelize, Transaction, col, fn } from 'sequelize';
import ExcelJS from 'exceljs';
import {
  assertProjectAccess,
  projectAccessContext,
} from '@/common/security/project-access';
import { DocumentWorkspaceActivity } from './models/document-workspace-activity.model';
import { DocumentWorkspaceRevision } from './models/document-workspace-revision.model';
import {
  DocWorkspaceConfig,
  WorkspaceAction,
  getWorkspaceConfig,
  resolveTransition,
} from './document-workspace.config';

const ACTIVITY_ACTION: Record<WorkspaceAction, string> = {
  submit: 'submitted',
  approve: 'approved',
  return: 'returned',
};

/** Turns line items into worksheet rows, honouring each column's numeric flag. */
export function lineRows(
  cfg: DocWorkspaceConfig,
  items: Record<string, unknown>[],
): (string | number | null)[][] {
  return items.map((item) =>
    cfg.lineColumns.map((column) => {
      const value = item[column.field];
      if (value === null || value === undefined || value === '') return null;
      return column.numeric ? Number(value) : String(value);
    }),
  );
}

@Injectable()
export class DocumentWorkspaceService {
  constructor(
    @InjectConnection() private readonly sequelize: Sequelize,
    @InjectModel(DocumentWorkspaceActivity)
    private readonly activityModel: typeof DocumentWorkspaceActivity,
    @InjectModel(DocumentWorkspaceRevision)
    private readonly revisionModel: typeof DocumentWorkspaceRevision,
  ) {}

  /** Status breakdown (count and value) for one document type, optionally one project. */
  async summary(key: string, projectId?: string) {
    const cfg = getWorkspaceConfig(key);
    if (projectId) assertProjectAccess(projectId);

    const where: Record<string, unknown> = {};
    if (projectId) where.project_id = projectId;
    const restricted = projectAccessContext.getStore()?.projectIds ?? [];
    if (restricted.length) where.project_id = { [Op.notIn]: restricted };

    const attributes: any[] = ['status', [fn('COUNT', col('id')), 'count']];
    if (cfg.totalField) {
      attributes.push([
        fn('COALESCE', fn('SUM', col(cfg.totalField)), 0),
        'total_value',
      ]);
    }
    const rows = (await cfg.model.findAll({
      attributes,
      where,
      group: ['status'],
      raw: true,
    })) as unknown as Record<string, unknown>[];

    const groups = rows.map((row) => ({
      status: String(row.status),
      count: Number(row.count ?? 0),
      total_value: Number(row.total_value ?? 0),
    }));
    return {
      doc_type: cfg.key,
      label: cfg.label,
      total_count: groups.reduce((sum, g) => sum + g.count, 0),
      total_value: groups.reduce((sum, g) => sum + g.total_value, 0),
      groups,
    };
  }

  async detail(key: string, id: string) {
    const cfg = getWorkspaceConfig(key);
    const record = await this.loadScoped(cfg, id);
    const items = await this.itemsFor(cfg, id);
    return { ...record.get({ plain: true }), items };
  }

  async activity(key: string, id: string) {
    const cfg = getWorkspaceConfig(key);
    await this.loadScoped(cfg, id);
    return this.activityModel.findAll({
      where: { doc_type: cfg.key, doc_id: id },
      order: [['created_at', 'DESC']],
      limit: 100,
    });
  }

  async revisions(key: string, id: string) {
    const cfg = getWorkspaceConfig(key);
    await this.loadScoped(cfg, id);
    return this.revisionModel.findAll({
      where: { doc_type: cfg.key, doc_id: id },
      order: [['revision_no', 'DESC']],
      attributes: { exclude: ['snapshot'] },
    });
  }

  /**
   * Runs one workflow step (submit / approve / return). The status check, the
   * update, the activity entry and (on approval) the revision snapshot all share
   * one transaction, and the row is locked so two approvers cannot race.
   */
  async transition(
    key: string,
    id: string,
    action: WorkspaceAction,
    note: string | undefined,
    actorId?: string,
  ) {
    const cfg = getWorkspaceConfig(key);
    if (!actorId?.trim()) {
      throw new UnauthorizedException('An authenticated user is required');
    }

    await this.sequelize.transaction(async (transaction) => {
      const record = await this.loadScoped(cfg, id, transaction);
      const from = String(record.get('status'));
      const to = resolveTransition(cfg, action, from);

      const patch: Record<string, unknown> = { status: to };
      if (cfg.steps[action]?.stamp && cfg.approvalColumns) {
        patch[cfg.approvalColumns.by] = actorId;
        patch[cfg.approvalColumns.at] = new Date();
      }
      if (cfg.updatedByColumn) patch[cfg.updatedByColumn] = actorId;
      await record.update(patch, { transaction });

      await this.activityModel.create(
        {
          doc_type: cfg.key,
          doc_id: id,
          user_id: actorId,
          action: ACTIVITY_ACTION[action],
          from_status: from,
          to_status: to,
          note: note?.trim() || null,
        } as DocumentWorkspaceActivity,
        { transaction },
      );

      if (action === 'approve') {
        const items = await this.itemsFor(cfg, id, transaction);
        const count = await this.revisionModel.count({
          where: { doc_type: cfg.key, doc_id: id },
          transaction,
        });
        await this.revisionModel.create(
          {
            doc_type: cfg.key,
            doc_id: id,
            revision_no: count + 1,
            status: to,
            snapshot: { ...record.get({ plain: true }), items },
            created_by: actorId,
          } as DocumentWorkspaceRevision,
          { transaction },
        );
      }
    });

    return this.detail(key, id);
  }

  async exportExcel(key: string, id: string) {
    const cfg = getWorkspaceConfig(key);
    const doc = await this.detail(key, id);
    const number = String(doc[cfg.numberField as keyof typeof doc] ?? id);

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(cfg.label.slice(0, 31));
    sheet.addRow([cfg.label, number]).font = { bold: true };
    sheet.addRow(['Status', String(doc.status)]);
    if (cfg.totalField) {
      sheet.addRow(['Total', Number(doc[cfg.totalField as keyof typeof doc] ?? 0)]);
    }
    sheet.addRow([]);
    sheet.addRow(cfg.lineColumns.map((c) => c.header)).font = { bold: true };
    for (const row of lineRows(cfg, doc.items as Record<string, unknown>[])) {
      sheet.addRow(row);
    }
    sheet.columns.forEach((column) => {
      column.width = 18;
    });

    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    const safe = number.replace(/[^\w.-]+/g, '-');
    return { buffer, filename: `${cfg.key}-${safe}.xlsx` };
  }

  private async loadScoped(
    cfg: DocWorkspaceConfig,
    id: string,
    transaction?: Transaction,
  ) {
    const record = await cfg.model.findByPk(
      id,
      transaction ? { transaction, lock: transaction.LOCK.UPDATE } : undefined,
    );
    if (!record) throw new NotFoundException(`${cfg.label} not found`);
    assertProjectAccess(record.get('project_id'));
    return record;
  }

  private async itemsFor(
    cfg: DocWorkspaceConfig,
    id: string,
    transaction?: Transaction,
  ): Promise<Record<string, unknown>[]> {
    const rows = await cfg.items.model.findAll({
      where: { [cfg.items.foreignKey]: id },
      order: [[cfg.items.orderBy, 'ASC']],
      transaction,
    });
    return rows.map((row) => row.get({ plain: true }) as Record<string, unknown>);
  }
}
