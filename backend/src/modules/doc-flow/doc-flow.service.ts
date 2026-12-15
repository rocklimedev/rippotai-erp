import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import {
  assertProjectAccess,
  projectAccessContext,
} from '@/common/security/project-access';
import { NotificationType } from '@/common/enums';
import {
  assertDocumentTypeAccess,
  hiddenDocumentTypes,
  type DocumentTypeLimits,
} from '@/common/security/document-type-access';
import { ApprovalPolicyService } from './approval-policy.service';
import { approvalText } from './approval-sql';
import { loadDocumentReviewStates } from './document-review-state';
import {
  assertFileApprovalCurrent,
  fileApprovalRequestState,
  isFileApprovalType,
} from './file-approval-request';
import { BoqService, LOCKED_STATUSES } from '../boqs/boq.service';
import { assertSiteRecceNotApproved } from '../reki/site-recce-approval';
import { DocumentsService } from '../documents/document.service';
import { DrawingsService } from '../documents/drawing.service';
import { NotificationsService } from '../engagement/notifications.service';
import { CommandCenterCacheService } from '../projects/command-center-cache.service';
import {
  computePartLevel,
  findPart,
  isLegacyPermission,
  LEVEL_RANK,
} from '../rbac/access-catalogue';
import {
  docType,
  DocType,
  REVIEW_ACTIONS,
  ReviewAction,
  DOC_TYPES,
  COMMAND_CENTER_REVIEW_TYPES,
} from './doc-registry';

export type Actor = {
  id: string;
  name?: string;
  roleName?: string | null;
  roleId?: string | null;
  permissions?: string[];
  document_type_access?: DocumentTypeLimits;
};

const ADMIN_ROLES = new Set(['ADMIN', 'SUPERADMIN']);
const SAFE = /^[a-z_]+$/;
const q = (ident: string) => {
  if (!SAFE.test(ident)) throw new Error(`Unsafe identifier ${ident}`);
  return '`' + ident + '`';
};

const ACTION_LABEL: Record<ReviewAction, string> = {
  approve: 'approved',
  revise: 'sent back for revision',
  reject: 'rejected',
  archive: 'archived',
};

@Injectable()
export class DocFlowService {
  private readonly logger = new Logger(DocFlowService.name);
  private owned = new Map<string, { at: number; perms: string[] }>();
  private children = new Map<
    string,
    { table: string; fk: string; via?: string }[]
  >();

  constructor(
    private readonly sequelize: Sequelize,
    private readonly notifications: NotificationsService,
    private readonly approvalPolicy: ApprovalPolicyService,
    private readonly boq: BoqService,
    private readonly documents: DocumentsService,
    private readonly drawings: DrawingsService,
    @Optional() private readonly commandCenterCache?: CommandCenterCacheService,
  ) {}

  type(key: string): DocType {
    const d = docType(key);
    if (!d) throw new BadRequestException('Unknown document type.');
    return d;
  }

  /* ------------------------------------------------------------ access */

  private async ownedPermissions(partKey: string) {
    const hit = this.owned.get(partKey);
    if (hit && Date.now() - hit.at < 60_000) return hit.perms;
    const part = findPart(partKey);
    const resources = part?.resources ?? [];
    const rows: { resource: string; action: string }[] = resources.length
      ? await this.sequelize.query(
          'SELECT resource, action FROM permissions WHERE resource IN (:resources)',
          { replacements: { resources }, type: QueryTypes.SELECT },
        )
      : [];
    const perms = [
      ...rows
        .filter((r) => !isLegacyPermission(r.resource, r.action))
        .map((r) => `${r.resource}:${r.action}`),
      ...(part?.permissions ?? []),
    ];
    this.owned.set(partKey, { at: Date.now(), perms });
    return perms;
  }

  async levelOf(actor: Actor, d: DocType) {
    if (ADMIN_ROLES.has(String(actor.roleName ?? '').toUpperCase()))
      return 'full';
    const owned = await this.ownedPermissions(d.part);
    return computePartLevel(owned, new Set(actor.permissions ?? [])).level;
  }

  async canReview(actor: Actor, d: DocType, id?: string) {
    if (
      LEVEL_RANK[await this.levelOf(actor, d)] < LEVEL_RANK.view ||
      !(await this.approvalPolicy.mayDecide(actor, d.key, id))
    )
      return false;
    if (
      id &&
      ['document', 'drawing'].includes(d.key) &&
      (hiddenDocumentTypes(actor).length ||
        projectAccessContext.getStore()?.projectIds.length)
    ) {
      try {
        const row = await this.row(d, id);
        if (!row || row[d.deletedCol ?? 'deleted_at']) return false;
        assertDocumentTypeAccess(actor, row.document_type_id, 'read');
      } catch (error) {
        if (error instanceof ForbiddenException) return false;
        throw error;
      }
    }
    return true;
  }

  async submitForReview(actor: Actor, type: string, id: string) {
    const d = this.type(type);
    if (type === 'boq')
      throw new BadRequestException('Submit BOQs from the BOQ workspace.');
    if (LEVEL_RANK[await this.levelOf(actor, d)] < LEVEL_RANK.edit)
      throw new ForbiddenException(
        `Edit access to ${d.label} is required to submit it.`,
      );
    const submit = async (transaction: Transaction) => {
      const row = await this.row(d, id, transaction);
      if (!row || row[d.deletedCol ?? 'deleted_at'])
        throw new NotFoundException(`${d.label} not found.`);
      assertDocumentTypeAccess(actor, row.document_type_id, 'update');
      const state = isFileApprovalType(type)
        ? await fileApprovalRequestState(this.sequelize, type, id, transaction)
        : undefined;
      if (state === 'pending')
        return { submitted: false, alreadyPending: true };
      await this.sequelize.query(
        `INSERT INTO document_approval_requests (entity_type, entity_id, requested_by, source_status)
         VALUES (:type, :id, :userId, :status)
         ON DUPLICATE KEY UPDATE
           requested_at = IF(NOT :resubmitting AND (source_status <=> VALUES(source_status)), requested_at, CURRENT_TIMESTAMP(6)),
           requested_by = IF(NOT :resubmitting AND (source_status <=> VALUES(source_status)), requested_by, VALUES(requested_by)),
           source_status = VALUES(source_status)`,
        {
          transaction,
          replacements: {
            type,
            id,
            userId: actor.id,
            status: d.statusCol ? (row[d.statusCol] ?? null) : null,
            resubmitting: state === 'resubmit',
          },
        },
      );
      await this.sequelize.query(
        `INSERT INTO document_approval_submissions (submitted_by, entity_type, entity_id, submitted_at)
         SELECT requested_by, entity_type, entity_id, requested_at FROM document_approval_requests
         WHERE entity_type = :type AND entity_id = :id AND requested_by = :userId
         ON DUPLICATE KEY UPDATE submitted_at = VALUES(submitted_at)`,
        { replacements: { type, id, userId: actor.id }, transaction },
      );
      return { submitted: true };
    };
    const result = await this.sequelize.transaction(submit);
    if (COMMAND_CENTER_REVIEW_TYPES.has(type))
      await this.commandCenterCache?.invalidate();
    return result;
  }

  private async assertRead(actor: Actor, d: DocType) {
    if (LEVEL_RANK[await this.levelOf(actor, d)] < LEVEL_RANK.view)
      throw new ForbiddenException(`No access to ${d.label}.`);
  }

  async shareProject(actor: Actor, type: string, id: string) {
    const d = this.type(type);
    await this.assertRead(actor, d);
    const row = await this.row(d, id);
    const projectId = d.projectCol && row?.[d.projectCol];
    if (!projectId || row[d.deletedCol ?? 'deleted_at'])
      throw new NotFoundException('Project document not found.');
    assertDocumentTypeAccess(actor, row.document_type_id, 'read');
    return String(projectId);
  }

  /* ------------------------------------------------------------ rows */

  private async row(d: DocType, id: string, transaction?: Transaction) {
    const [row] = await this.sequelize.query<any>(
      `SELECT * FROM ${q(d.table)} WHERE id = :id LIMIT 1${transaction ? ' FOR UPDATE' : ''}`,
      { replacements: { id }, type: QueryTypes.SELECT, transaction },
    );
    assertProjectAccess(
      d.projectLevel ? id : d.projectCol && row?.[d.projectCol],
    );
    return row;
  }

  private async childTables(table: string) {
    if (this.children.has(table)) return this.children.get(table)!;
    const rows: { table_name: string; column_name: string }[] =
      await this.sequelize.query(
        `SELECT TABLE_NAME AS table_name, COLUMN_NAME AS column_name
           FROM information_schema.KEY_COLUMN_USAGE
          WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME = :table
            AND REFERENCED_COLUMN_NAME = 'id'`,
        { replacements: { table }, type: QueryTypes.SELECT },
      );
    // Other documents and history/log tables that merely point at this one are not
    // part of its content (a BOQ's comparisons, estimates, versions, activity…).
    const docTables = new Set(DOC_TYPES.map((t) => t.table));
    const history =
      /(_versions|_activities|_activity|_logs|_revisions|_reviews)$/;
    const declared = DOC_TYPES.find((t) => t.table === table)?.children ?? [];
    const list: { table: string; fk: string; via?: string }[] = [
      ...rows
        .filter((r) => SAFE.test(r.table_name) && SAFE.test(r.column_name))
        .filter(
          (r) =>
            !docTables.has(r.table_name) &&
            !history.test(r.table_name) &&
            r.table_name !== 'budget_estimates',
        )
        .map((r) => ({ table: r.table_name, fk: r.column_name })),
      ...declared.filter(
        (c) =>
          SAFE.test(c.table) &&
          SAFE.test(c.fk) &&
          (!c.via || SAFE.test(c.via)) &&
          !rows.some((r) => r.table_name === c.table && !c.via),
      ),
    ];
    // direct children first, then rows one level down (`via`)
    list.sort((a, b) => Number(!!a.via) - Number(!!b.via));
    this.children.set(table, list);
    return list;
  }

  /* ------------------------------------------------------------ reviews */

  private async assertCommentAccess(actor: Actor, type: string, id: string) {
    if (type !== 'drawing' && type !== 'document')
      throw new BadRequestException(
        'Comments are available on drawings and uploaded documents.',
      );
    const d = this.type(type);
    await this.assertRead(actor, d);
    const row = await this.row(d, id);
    if (!row || row[d.deletedCol ?? 'deleted_at'])
      throw new NotFoundException(`${d.label} not found.`);
    assertDocumentTypeAccess(actor, row.document_type_id, 'read');
  }

  async listComments(actor: Actor, type: string, id: string) {
    await this.assertCommentAccess(actor, type, id);
    return this.sequelize.query(
      `SELECT c.id, c.parent_id, c.comment, c.created_at, u.name AS user_name, u.avatar_url
         FROM document_comments c LEFT JOIN users u ON ${approvalText('u.id')} = ${approvalText('c.user_id')}
        WHERE c.entity_type = :type AND c.entity_id = :id
        ORDER BY c.created_at, c.id`,
      { replacements: { type, id }, type: QueryTypes.SELECT },
    );
  }

  async addComment(
    actor: Actor,
    type: string,
    id: string,
    input: unknown,
    parentId?: unknown,
  ) {
    const comment = typeof input === 'string' ? input.trim() : '';
    if (!comment) throw new BadRequestException('A comment is required.');
    if (comment.length > 4000)
      throw new BadRequestException('Comment is too long.');
    await this.assertCommentAccess(actor, type, id);
    if (parentId != null) {
      if (typeof parentId !== 'string' || parentId.length !== 36)
        throw new BadRequestException('Invalid comment thread.');
      const [parent] = await this.sequelize.query(
        `SELECT id FROM document_comments
          WHERE id = :parentId AND entity_type = :type AND entity_id = :id AND parent_id IS NULL`,
        { replacements: { parentId, type, id }, type: QueryTypes.SELECT },
      );
      if (!parent) throw new NotFoundException('Comment thread not found.');
    }
    const commentId = randomUUID();
    await this.sequelize.query(
      `INSERT INTO document_comments (id, entity_type, entity_id, user_id, comment, parent_id)
       VALUES (:commentId, :type, :id, :userId, :comment, :parentId)`,
      {
        replacements: {
          commentId,
          type,
          id,
          userId: actor.id,
          parentId: parentId ?? null,
          comment,
        },
      },
    );
    return { id: commentId };
  }

  async listReviews(actor: Actor, type: string, entityId: string) {
    const d = this.type(type);
    await this.assertRead(actor, d);
    if (projectAccessContext.getStore()) await this.row(d, entityId);
    const reviews = await this.sequelize.query(
      `SELECT r.id, r.action, r.comment, r.version, r.created_at,
              r.user_id, u.name AS user_name
         FROM document_reviews r LEFT JOIN users u ON ${approvalText('u.id')} = ${approvalText('r.user_id')}
        WHERE r.entity_type = :type AND r.entity_id = :entityId
        ORDER BY r.created_at DESC, r.id DESC`,
      { replacements: { type, entityId }, type: QueryTypes.SELECT },
    );
    const revisions = await this.sequelize.query(
      `SELECT s.id, s.version, s.created_at, s.user_id, u.name AS user_name
         FROM document_snapshots s LEFT JOIN users u ON ${approvalText('u.id')} = ${approvalText('s.user_id')}
        WHERE s.entity_type = :type AND s.entity_id = :entityId
        ORDER BY s.version DESC, s.created_at DESC`,
      { replacements: { type, entityId }, type: QueryTypes.SELECT },
    );
    const meta = (await this.meta(actor, type, [entityId]))[entityId];
    return {
      reviews,
      revisions,
      state: meta ?? null,
      canReview: await this.canReview(actor, d, entityId),
    };
  }

  async revision(actor: Actor, type: string, snapshotId: string) {
    const d = this.type(type);
    await this.assertRead(actor, d);
    const [row] = await this.sequelize.query<any>(
      `SELECT id, entity_id, version, data, created_at FROM document_snapshots
        WHERE id = :snapshotId AND entity_type = :type`,
      { replacements: { snapshotId, type }, type: QueryTypes.SELECT },
    );
    if (!row) throw new NotFoundException('Revision not found.');
    const data = JSON.parse(row.data || '{}');
    if (projectAccessContext.getStore()) {
      await this.row(d, row.entity_id);
      if (d.projectCol) assertProjectAccess(data[d.table]?.[d.projectCol]);
    }
    if (type !== 'procurement-sheet') return { ...row, data };

    const { procurement_after: saved, ...snapshot } = data;
    const replacements = { type, id: row.entity_id, version: row.version };
    const [next] = saved
      ? []
      : await this.sequelize.query<any>(
          `SELECT data FROM document_snapshots
        WHERE entity_type = :type AND entity_id = :id AND version > :version
        ORDER BY version ASC LIMIT 1`,
          { replacements, type: QueryTypes.SELECT },
        );
    const nextData = next && JSON.parse(next.data || '{}');
    const items: any[] =
      saved?.items ??
      (nextData
        ? (nextData.material_procurement_items ?? [])
        : await this.sequelize.query<any>(
            `SELECT i.*, p.sheets FROM material_procurement_items i
           JOIN material_procurements p ON p.id = i.procurement_id
           WHERE i.procurement_id = :id`,
            { replacements: { id: row.entity_id }, type: QueryTypes.SELECT },
          ));
    const materialIds = [
      ...new Set(
        items
          .map((item) =>
            item.materialMaster ? null : (item.materialId ?? item.material_id),
          )
          .filter(Boolean),
      ),
    ];
    const materials = materialIds.length
      ? await this.sequelize.query<any>(
          'SELECT id, name, category, material_code FROM material_masters WHERE id IN (:materialIds)',
          { replacements: { materialIds }, type: QueryTypes.SELECT },
        )
      : [];
    return {
      ...row,
      data: snapshot,
      procurementComparison: {
        items,
        materials,
        sheets:
          saved?.sheets ??
          nextData?.material_procurements?.sheets ??
          items[0]?.sheets,
      },
    };
  }

  async saveDrawingRedlines(
    actor: Actor,
    id: string,
    revisionId: string,
    strokes: unknown,
  ) {
    if (!(await this.canReview(actor, this.type('drawing'), id)))
      throw new ForbiddenException('Only the assigned approver can share redlines.');
    return this.drawings.saveRedlines(id, revisionId, actor, strokes);
  }

  async review(
    actor: Actor,
    body: {
      entity_type?: string;
      entity_id?: string;
      action?: string;
      comment?: string;
      revision_id?: string;
    },
  ) {
    const d = this.type(String(body.entity_type ?? ''));
    const action = String(body.action ?? '') as ReviewAction;
    if (!REVIEW_ACTIONS.includes(action))
      throw new BadRequestException('Unknown review action.');
    const comment = String(body.comment ?? '').trim();
    if ((action === 'revise' || action === 'reject') && !comment)
      throw new BadRequestException('A comment is required.');
    if (comment.length > 4000)
      throw new BadRequestException('Comment is too long.');
    const entityId = String(body.entity_id ?? '');
    const expectedRevision = d.key === 'drawing' ? body.revision_id : undefined;
    if (!(await this.canReview(actor, d, entityId)))
      throw new ForbiddenException(
        `Only the assigned approver of ${d.label} can review it.`,
      );
    const nativeApproval =
      action === 'approve' && ['boq', 'document', 'drawing'].includes(d.key);
    if (nativeApproval && d.key === 'boq') {
      const row = await this.row(d, entityId);
      if (!row || row[d.deletedCol ?? 'deleted_at'])
        throw new NotFoundException(`${d.label} not found.`);
      assertDocumentTypeAccess(actor, row.document_type_id, 'read');
      await this.boq.approve(
        entityId,
        { remarks: comment || undefined },
        actor.id,
      );
    }
    const owner = await this.sequelize.transaction(async (transaction) => {
      const [row] = await this.sequelize.query<any>(
        `SELECT * FROM ${q(d.table)} WHERE id = :entityId FOR UPDATE`,
        { replacements: { entityId }, transaction, type: QueryTypes.SELECT },
      );
      if (!row || row[d.deletedCol ?? 'deleted_at'])
        throw new NotFoundException(`${d.label} not found.`);
      assertDocumentTypeAccess(actor, row.document_type_id, 'read');
      if (d.key === 'document') {
        if (nativeApproval)
          await this.documents.approveUploaded(
            entityId,
            undefined,
            transaction,
          );
        else
          await assertFileApprovalCurrent(
            this.sequelize,
            d.key,
            entityId,
            transaction,
          );
      }
      if (action === 'approve' && d.key === 'client-brief') {
        const [latest] = await this.sequelize.query<{ id: string }>(
          `SELECT id FROM project_briefs WHERE project_id = :projectId AND deleted_at IS NULL
           ORDER BY version DESC, id DESC LIMIT 1`,
          {
            replacements: { projectId: row.project_id },
            transaction,
            type: QueryTypes.SELECT,
          },
        );
        if (latest?.id !== entityId)
          throw new BadRequestException(
            'Only the latest brief version can progress.',
          );
      }
      let version: number | null;
      if (d.key === 'drawing') {
        const { revision } = await this.drawings.recordReviewDecision(
          entityId,
          actor.id,
          action,
          transaction,
          expectedRevision,
          comment,
        );
        const number = /^v?(\d+)$/i.exec(revision.revision)?.[1];
        version = number === undefined ? null : Number(number);
      } else {
        version = (await this.versionOf(d, row)) ?? null;
      }
      const projectId = d.projectCol ? (row[d.projectCol] ?? null) : null;
      await this.sequelize.query(
        'DELETE FROM document_approval_requests WHERE entity_type = :type AND entity_id = :entityId',
        { replacements: { type: d.key, entityId }, transaction },
      );
      await this.sequelize.query(
        `INSERT INTO document_reviews
           (id, entity_type, entity_id, project_id, action, comment, version, user_id, created_at)
         VALUES (:id, :type, :entityId, :projectId, :action, :comment, :version, :userId, NOW())`,
        {
          replacements: {
            id: randomUUID(),
            type: d.key,
            entityId,
            projectId,
            action,
            comment: comment || null,
            version,
            userId: actor.id,
          },
          transaction,
        },
      );
      const map = nativeApproval ? undefined : d.statusMap?.[action];
      if (d.statusCol && map) {
        const { to, from, set } =
          typeof map === 'string'
            ? { to: map, from: undefined, set: undefined }
            : map;
        const current = row[d.statusCol];
        if (from && !from.includes(current))
          throw new BadRequestException(
            `${d.label} cannot be ${ACTION_LABEL[action]} from its current status.`,
          );
        {
          const extra = Object.entries(set ?? {})
            .map(
              ([col, v]) =>
                `, ${q(col)} = ${v === 'now' ? 'NOW()' : ':userId'}`,
            )
            .join('');
          await this.sequelize.query(
            `UPDATE ${q(d.table)} SET ${q(d.statusCol)} = :to${extra} WHERE id = :entityId`,
            { replacements: { to, entityId, userId: actor.id }, transaction },
          );
        }
      }
      return d.ownerCol ? row[d.ownerCol] : null;
    });
    if (COMMAND_CENTER_REVIEW_TYPES.has(d.key))
      await this.commandCenterCache?.invalidate();
    if (owner && owner !== actor.id)
      this.notifications
        .create({
          user_id: owner,
          type: NotificationType.SYSTEM,
          entity_type: d.key,
          entity_id: entityId,
          title: `${d.label} ${ACTION_LABEL[action]}`,
          message: `${actor.name || 'A reviewer'} ${ACTION_LABEL[action]} your ${d.label}${comment ? `: ${comment.slice(0, 400)}` : '.'}`,
        } as any)
        .catch((e) =>
          this.logger.warn(`Review notification failed: ${e.message}`),
        );

    return this.listReviews(actor, d.key, entityId);
  }

  /* ------------------------------------------------------------ meta */

  private async versionOf(d: DocType, row: any): Promise<number | undefined> {
    if (d.versionCol && row?.[d.versionCol] != null) {
      const n = parseInt(String(row[d.versionCol]).replace(/^v/i, ''), 10);
      if (Number.isFinite(n)) return n;
    }
    if (d.projectLevel) return undefined;
    const [r] = await this.sequelize.query<any>(
      `SELECT COALESCE(MAX(version), 0) AS v FROM document_snapshots
        WHERE entity_type = :type AND entity_id = :id`,
      { replacements: { type: d.key, id: row.id }, type: QueryTypes.SELECT },
    );
    return Number(r?.v ?? 0) + 1;
  }

  /**
   * Review state, version and revision count for every document of a type
   * (or the given ids). State: the latest review action, or "revised" when a
   * newer version was saved after it.
   */
  async meta(actor: Actor, type: string, ids?: string[]) {
    const d = this.type(type);
    await this.assertRead(actor, d);
    const restrictedProjects =
      projectAccessContext.getStore()?.projectIds ?? [];
    return loadDocumentReviewStates(this.sequelize, d, ids, restrictedProjects);
  }

  async capabilities(actor: Actor, type: string, id?: string) {
    const d = this.type(type);
    const level = await this.levelOf(actor, d);
    const canReview = await this.canReview(actor, d, id);
    const canSubmit = type !== 'boq' && LEVEL_RANK[level] >= LEVEL_RANK.edit;
    let submissionState;
    if (id && isFileApprovalType(type) && (canSubmit || canReview)) {
      const row = await this.row(d, id);
      assertDocumentTypeAccess(actor, row?.document_type_id, 'read');
      if (row)
        submissionState = await fileApprovalRequestState(
          this.sequelize,
          type,
          id,
        );
    }
    return {
      level,
      canReview: canReview && submissionState !== 'resubmit',
      canSubmit,
      submissionState,
    };
  }

  /** Minimal rows for document types without a flat list API. */
  async rows(actor: Actor, type: string) {
    const d = this.type(type);
    await this.assertRead(actor, d);
    const where = [
      d.rowsWhere,
      d.deletedCol && !d.rowsWhere ? `${q(d.deletedCol)} IS NULL` : null,
    ].filter(Boolean);
    const name = d.projectLevel ? 'name' : d.nameCol ? q(d.nameCol) : 'NULL';
    const project = d.projectCol ? q(d.projectCol) : 'NULL';
    const restrictedProjects =
      projectAccessContext.getStore()?.projectIds ?? [];
    const scope = d.projectLevel ? 'id' : project;
    if (restrictedProjects.length && scope !== 'NULL') {
      where.push(`(${scope} IS NULL OR ${scope} NOT IN (:restrictedProjects))`);
    }
    const status = d.statusCol ? q(d.statusCol) : 'NULL';
    const owner = d.ownerCol ? q(d.ownerCol) : 'NULL';
    const updated = d.projectLevel
      ? 'updated_at'
      : `COALESCE(updated_at, created_at)`;
    return this.sequelize.query(
      `SELECT id, ${project} AS project_id, ${name} AS name, ${status} AS status,
              ${owner} AS owner_id, ${updated} AS updated_at
         FROM ${q(d.table)} ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY updated_at DESC LIMIT 2000`,
      { type: QueryTypes.SELECT, replacements: { restrictedProjects } },
    );
  }

  /** Latest saved document of a type for a project (refill on create). */
  async existing(actor: Actor, type: string, projectId: string) {
    const d = this.type(type);
    await this.assertRead(actor, d);
    assertProjectAccess(projectId);
    if (!projectId || !d.projectCol || d.projectLevel) return { id: null };
    const order =
      d.versionChain && d.versionCol ? `${q(d.versionCol)} DESC,` : '';
    const rows: any[] = await this.sequelize.query(
      `SELECT id FROM ${q(d.table)}
        WHERE ${q(d.projectCol)} = :projectId
          ${d.deletedCol ? `AND ${q(d.deletedCol)} IS NULL` : ''}
          ${d.statusCol ? `AND COALESCE(LOWER(${q(d.statusCol)}), '') NOT IN ('archived', 'cancelled')` : ''}
          AND id NOT IN (SELECT r.entity_id FROM document_reviews r
                          JOIN (SELECT entity_id, MAX(created_at) at FROM document_reviews
                                 WHERE entity_type = :type GROUP BY entity_id) l
                            ON l.entity_id = r.entity_id AND l.at = r.created_at
                         WHERE r.entity_type = :type AND r.action = 'archive')
        ORDER BY ${order} updated_at DESC LIMIT 1`,
      { replacements: { projectId, type }, type: QueryTypes.SELECT },
    );
    return { id: rows[0]?.id ?? null };
  }

  /* ------------------------------------------------------------ snapshots */

  /** Captures the current state of a document before a save (called by the interceptor). */
  async captureBefore(
    d: DocType,
    key: string,
    by: 'id' | 'project' | 'child' = 'id',
    child?: { table: string; parentCol: string },
  ) {
    if (by === 'child') {
      if (!child || !SAFE.test(child.table) || !SAFE.test(child.parentCol))
        return undefined;
      const [link] = await this.sequelize.query<any>(
        `SELECT ${q(child.parentCol)} AS pid FROM ${q(child.table)} WHERE id = :key LIMIT 1`,
        { replacements: { key }, type: QueryTypes.SELECT },
      );
      if (!link?.pid) return undefined;
      key = link.pid;
      by = 'id';
    }
    const where =
      by === 'project' && d.projectCol
        ? `${q(d.projectCol)} = :key ${d.deletedCol ? `AND ${q(d.deletedCol)} IS NULL` : ''} ORDER BY updated_at DESC`
        : 'id = :key';
    const [row] = await this.sequelize.query<any>(
      `SELECT * FROM ${q(d.table)} WHERE ${where} LIMIT 1`,
      { replacements: { key }, type: QueryTypes.SELECT },
    );
    if (!row) return undefined;
    assertProjectAccess(
      d.projectLevel ? row.id : d.projectCol && row[d.projectCol],
    );
    const data: Record<string, any> = { [d.table]: row };
    for (const c of await this.childTables(d.table)) {
      if (c.via) {
        const parents = ((data[c.via] as any[]) || [])
          .map((p) => p.id)
          .filter(Boolean);
        data[c.table] = parents.length
          ? await this.sequelize.query(
              `SELECT * FROM ${q(c.table)} WHERE ${q(c.fk)} IN (:parents) LIMIT 5000`,
              { replacements: { parents }, type: QueryTypes.SELECT },
            )
          : [];
        continue;
      }
      data[c.table] = await this.sequelize.query(
        `SELECT * FROM ${q(c.table)} WHERE ${q(c.fk)} = :id LIMIT 2000`,
        { replacements: { id: row.id }, type: QueryTypes.SELECT },
      );
    }
    return { row, data };
  }

  /** Stores the captured state as the previous version; one per minute per document. */
  async commitSnapshot(
    d: DocType,
    captured: { row: any; data: any },
    actor?: Actor,
    force = false,
  ) {
    const { row, data } = captured;
    const [recent] = force
      ? []
      : await this.sequelize.query<any>(
          `SELECT id FROM document_snapshots
        WHERE entity_type = :type AND entity_id = :id
          AND created_at > NOW() - INTERVAL 60 SECOND
          ${
            d.key === 'project-planner'
              ? `AND version >= COALESCE(
            (SELECT MAX(version) FROM document_reviews
              WHERE entity_type = :type AND entity_id = :id AND action = 'approve'), 0)`
              : ''
          }
        LIMIT 1`,
          {
            replacements: { type: d.key, id: row.id },
            type: QueryTypes.SELECT,
          },
        );
    if (recent) return;
    const version = (await this.versionOf(d, row)) ?? 1;
    await this.sequelize.query(
      `INSERT INTO document_snapshots
         (id, entity_type, entity_id, project_id, version, data, user_id, created_at)
       VALUES (:id, :type, :entityId, :projectId, :version, :data, :userId, NOW())`,
      {
        replacements: {
          id: randomUUID(),
          type: d.key,
          entityId: row.id,
          projectId: d.projectCol ? (row[d.projectCol] ?? null) : null,
          version,
          data: JSON.stringify(data),
          userId: actor?.id ?? null,
        },
      },
    );
    if (COMMAND_CENTER_REVIEW_TYPES.has(d.key))
      await this.commandCenterCache?.invalidate();
    if (d.bumpVersion && d.versionCol) {
      const col = q(d.versionCol);
      if (d.versionChain && d.projectCol)
        await this.sequelize.query(
          `UPDATE ${q(d.table)} t
             JOIN (SELECT COALESCE(MAX(${col}), 0) + 1 AS nv FROM ${q(d.table)}
                    WHERE ${q(d.projectCol)} = :projectId) m
              SET t.${col} = GREATEST(m.nv, :next) WHERE t.id = :id`,
          {
            replacements: {
              projectId: row[d.projectCol],
              next: version + 1,
              id: row.id,
            },
          },
        );
      else
        await this.sequelize.query(
          `UPDATE ${q(d.table)} SET ${col} = :next WHERE id = :id`,
          { replacements: { next: version + 1, id: row.id } },
        );
    }
  }

  /* ------------------------------------------------------------ restore */

  /**
   * Make an earlier version current again: the present state is kept as a new
   * revision first, then the document row and its child rows (items, lines…)
   * are put back as they were in the snapshot. Rows added after that version
   * are removed when nothing else depends on them. All or nothing.
   */
  async restore(actor: Actor, type: string, snapshotId: string) {
    const d = this.type(type);
    if (LEVEL_RANK[await this.levelOf(actor, d)] < LEVEL_RANK.edit)
      throw new ForbiddenException(`You can view but not edit ${d.label}.`);
    const snap = await this.revision(actor, type, snapshotId);
    const data: Record<string, any> = snap.data || {};
    const main = data[d.table];
    if (!main?.id)
      throw new BadRequestException(
        'This revision has no saved data to restore.',
      );
    const current = await this.captureBefore(d, main.id);
    if (!current) throw new NotFoundException(`${d.label} no longer exists.`);

    const ident = /^[A-Za-z0-9_]+$/;
    const bq = (s: string) => {
      if (!ident.test(s)) throw new BadRequestException('Unsafe identifier.');
      return `\`${s}\``;
    };
    const columnsOf = async (table: string) =>
      new Set(
        (
          await this.sequelize.query<{ c: string }>(
            `SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :table`,
            { replacements: { table }, type: QueryTypes.SELECT },
          )
        ).map((r) => r.c),
      );
    const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
    const value = (v: any) => {
      if (v === null || v === undefined) return null;
      if (typeof v === 'string' && iso.test(v))
        return v.replace('T', ' ').replace(/(\.\d+)?Z$/, '');
      if (typeof v === 'object') return JSON.stringify(v);
      return v;
    };
    const KEEP = new Set([
      'id',
      'created_at',
      'createdAt',
      'created_by',
      'deleted_at',
      'deletedAt',
    ]);
    if (d.versionCol) KEEP.add(d.versionCol);

    await this.sequelize.transaction(async (transaction) => {
      // 1. the document row
      if (d.key === 'site-recce' || d.key === 'boq') {
        const [row] = await this.sequelize.query<any>(
          `SELECT * FROM ${q(d.table)} WHERE id = :id AND deleted_at IS NULL FOR UPDATE`,
          {
            replacements: { id: main.id },
            transaction,
            type: QueryTypes.SELECT,
          },
        );
        if (!row) throw new NotFoundException(`${d.label} no longer exists.`);
        if (d.key === 'site-recce') {
          await assertSiteRecceNotApproved(
            this.sequelize,
            main.id,
            transaction,
          );
        } else if (row.locked || LOCKED_STATUSES.includes(row.status)) {
          throw new ForbiddenException(
            'A locked BOQ cannot be restored to an earlier revision',
          );
        }
      }
      const cols = await columnsOf(d.table);
      const sets = Object.keys(main).filter(
        (k) => cols.has(k) && !KEEP.has(k) && ident.test(k),
      );
      const repl: Record<string, any> = { id: main.id };
      sets.forEach((k, i) => (repl[`v${i}`] = value(main[k])));
      if (sets.length)
        await this.sequelize.query(
          `UPDATE ${bq(d.table)} SET ${sets.map((k, i) => `${bq(k)} = :v${i}`).join(', ')} WHERE id = :id`,
          { replacements: repl, transaction },
        );

      // 2. child rows, parents before children (a child table may point at another)
      const children = (await this.childTables(d.table)).filter((c) =>
        Array.isArray(data[c.table]),
      );
      const refs = await this.sequelize.query<{ t: string; r: string }>(
        `SELECT TABLE_NAME AS t, REFERENCED_TABLE_NAME AS r FROM information_schema.KEY_COLUMN_USAGE
          WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL`,
        { type: QueryTypes.SELECT },
      );
      const dependsOn = (a: string, b: string) =>
        refs.some((x) => x.t === a && x.r === b && a !== b);
      const ordered = [...children].sort(
        (a, b) =>
          Number(!!a.via) - Number(!!b.via) ||
          (dependsOn(a.table, b.table)
            ? 1
            : dependsOn(b.table, a.table)
              ? -1
              : 0),
      );
      for (const c of ordered) {
        const ccols = await columnsOf(c.table);
        const rows: any[] = data[c.table];
        for (const row of rows) {
          const keys = Object.keys(row).filter(
            (k) => ccols.has(k) && ident.test(k),
          );
          if (!keys.includes('id')) continue;
          const rr: Record<string, any> = {};
          keys.forEach((k, i) => (rr[`c${i}`] = value(row[k])));
          await this.sequelize.query(
            `INSERT INTO ${bq(c.table)} (${keys.map(bq).join(', ')}) VALUES (${keys.map((_, i) => `:c${i}`).join(', ')})
             ON DUPLICATE KEY UPDATE ${
               keys
                 .filter((k) => k !== 'id')
                 .map((k) => `${bq(k)} = VALUES(${bq(k)})`)
                 .join(', ') || 'id = id'
             }`,
            { replacements: rr, transaction },
          );
        }
      }
      // rows added after this version: drop them (children first) unless something else still needs them
      for (const c of [...ordered].reverse()) {
        const keep = (data[c.table] as any[]).map((r) => r.id).filter(Boolean);
        let parentIds: string[] = [main.id];
        if (c.via) {
          const viaFk = children.find((x) => x.table === c.via)?.fk;
          if (!viaFk) continue;
          parentIds = (
            await this.sequelize.query<{ id: string }>(
              `SELECT id FROM ${bq(c.via)} WHERE ${bq(viaFk)} = :pid`,
              {
                replacements: { pid: main.id },
                type: QueryTypes.SELECT,
                transaction,
              },
            )
          ).map((x) => x.id);
          if (!parentIds.length) continue;
        }
        const extra = await this.sequelize.query<{ id: string }>(
          `SELECT id FROM ${bq(c.table)} WHERE ${bq(c.fk)} IN (:pids)${keep.length ? ' AND id NOT IN (:keep)' : ''}`,
          {
            replacements: { pids: parentIds, keep },
            type: QueryTypes.SELECT,
            transaction,
          },
        );
        for (const x of extra) {
          try {
            await this.sequelize.query(
              `DELETE FROM ${bq(c.table)} WHERE id = :id`,
              {
                replacements: { id: x.id },
                transaction,
              },
            );
          } catch {
            /* still referenced elsewhere (e.g. an item on a delivery challan) — keep it */
          }
        }
      }
    });

    // the state before the restore becomes a revision of its own (and the version moves on)
    await this.commitSnapshot(d, current, actor, true);
    return { restored: true, entityId: main.id, fromVersion: snap.version };
  }
}
