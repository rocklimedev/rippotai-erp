import { Injectable } from '@nestjs/common';
import { hiddenDocumentTypes } from '@/common/security/document-type-access';
import { projectAccessContext } from '@/common/security/project-access';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { Actor, DocFlowService } from './doc-flow.service';
import { DOC_TYPES, DocType } from './doc-registry';
import { approvalText } from './approval-sql';
import {
  currentFileApproval,
  isFileApprovalType,
} from './file-approval-request';
import { CONCEPT_DESIGN_02_CODE } from '../documents/project-status-sources';
import {
  ApprovalPolicyService,
  assignedApprover,
} from './approval-policy.service';
import { LEVEL_RANK } from '../rbac/access-catalogue';
import { TITLE_COL } from './record-context.service';

// "My approvals": every flow document waiting for the current user's
// decision. A document is waiting when its own status is one of its type's
// pending states (submitted / awaiting approval / under review …) and no
// review was recorded since it was last saved, or it was explicitly submitted.

const COMMON_PENDING = [
  'submitted',
  'pending',
  'pending_approval',
  'awaiting_approval',
  'pending_review',
  'under_review',
  'in_review',
  'review',
];

// Per type: extra pending states, the column holding the document number and
// the column used as its name. A short code is derived from the project code
// when the type has no number of its own (e.g. CB-PRJ-001).
const PENDING: Record<
  string,
  {
    extra?: string[];
    only?: string[];
    codeCol?: string;
    nameCol?: string;
    prefix: string;
  }
> = {
  'client-brief': { extra: ['ready_for_design'], prefix: 'CB' },
  'scope-of-work': { prefix: 'SOW' },
  'procurement-sheet': { codeCol: 'procurement_no', prefix: 'PS' },
  boq: { codeCol: 'boq_number', nameCol: 'title', prefix: 'BOQ' },
  'budget-estimate': { codeCol: 'estimate_number', prefix: 'EST' },
  quotation: {
    codeCol: 'quotation_number',
    nameCol: 'vendor_name',
    prefix: 'QTN',
  },
  'purchase-order': {
    only: ['pending_approval'],
    codeCol: 'po_number',
    nameCol: 'agency_name',
    prefix: 'PO',
  },
  'work-order': {
    only: ['pending_approval'],
    codeCol: 'wo_id',
    nameCol: 'contractor_company_name',
    prefix: 'WO',
  },
  checklist: { only: ['completed'], nameCol: 'checklist_name', prefix: 'CL' },
  document: { codeCol: 'doc_no', nameCol: 'title', prefix: 'DOC' },
  drawing: { codeCol: 'drawing_number', nameCol: 'title', prefix: 'DWG' },
};

export type PendingApproval = {
  type: string;
  type_label: string;
  id: string;
  code: string | null;
  name: string | null;
  version: number | null;
  revision_label?: string;
  status: string;
  project_id: string | null;
  project_name: string | null;
  project_code: string | null;
  submitted_by: string | null;
  submitted_by_name: string | null;
  since: string | null;
  can_decide?: boolean;
  preview_file?: {
    name: string | null;
    mime: string | null;
    size: number | string | null;
    revision_id?: string;
  };
};

type SubmissionRow = {
  id: string;
  code: string | null;
  name: string | null;
  project_id: string | null;
  project_name: string | null;
  submitted_at: Date;
  status: string;
};

const SAFE = /^[a-z_]+$/;
const q = (ident: string) => {
  if (!SAFE.test(ident)) throw new Error(`Unsafe identifier ${ident}`);
  return '`' + ident + '`';
};

@Injectable()
export class ApprovalsService {
  private cols = new Map<string, Set<string>>();

  constructor(
    private readonly sequelize: Sequelize,
    private readonly flow: DocFlowService,
    private readonly policy: ApprovalPolicyService,
  ) {}

  private async columns(table: string) {
    if (this.cols.has(table)) return this.cols.get(table)!;
    const rows: { c: string }[] = await this.sequelize.query(
      `SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :table`,
      { replacements: { table }, type: QueryTypes.SELECT },
    );
    const set = new Set(rows.map((r) => r.c));
    this.cols.set(table, set);
    return set;
  }

  private async pendingOf(
    d: DocType,
    hiddenTypes: string[],
    includePreview: boolean,
  ): Promise<PendingApproval[]> {
    const cfg = PENDING[d.key] ?? { prefix: d.label };
    const cols = await this.columns(d.table);
    const has = (c?: string) => !!c && SAFE.test(c) && cols.has(c);
    if (!has('id')) return [];
    const projectCols = await this.columns('projects');
    const states = cfg.only ?? [...COMMON_PENDING, ...(cfg.extra ?? [])];
    const t = (c?: string) => (has(c) ? `t.${q(c!)}` : 'NULL');
    const updated = has('updated_at')
      ? has('created_at')
        ? 'COALESCE(t.updated_at, t.created_at)'
        : 't.updated_at'
      : t('created_at');
    const owner = has(d.ownerCol)
      ? `COALESCE(${approvalText('a.requested_by')}, ${approvalText(`t.${q(d.ownerCol!)}`)})`
      : 'a.requested_by';
    const project = has(d.projectCol ?? undefined)
      ? `t.${q(d.projectCol!)}`
      : null;
    const restrictedProjects =
      projectAccessContext.getStore()?.projectIds ?? [];
    const scope = d.projectLevel ? 't.id' : project;
    const drawing = d.key === 'drawing';
    const design = d.key === 'document' && has('document_type_id');
    const fileRequest = isFileApprovalType(d.key);
    const drawingFile = includePreview && drawing;
    const relatedConcept = `older.project_id = t.project_id AND older.document_type_id = t.document_type_id`;
    const olderConcept = `(older.created_at < t.created_at OR (older.created_at = t.created_at AND older.id < t.id))`;
    const versionNumber = (column: string) =>
      `CASE WHEN ${column} REGEXP '^[vV]?[0-9]+$' THEN GREATEST(1, CAST(TRIM(LEADING 'V' FROM UPPER(${column})) AS UNSIGNED)) ELSE 1 END`;
    const revisionFields = drawing
      ? ', v.revision AS revision_label'
      : design
        ? `, CASE WHEN dt.phase_code = '05_DESIGN' THEN CONCAT('R',
            ${versionNumber('t.version')} - 1 +
            CASE WHEN dt.code = '${CONCEPT_DESIGN_02_CODE}' THEN COALESCE(
              (SELECT SUM(${versionNumber('older.version')}) FROM documents older WHERE ${relatedConcept} AND ${olderConcept}), 0)
            ELSE 0 END) END AS revision_label`
        : '';
    const fileFields = drawingFile
      ? ', v.filename AS file_name, v.mime AS file_mime, v.size AS file_size, v.id AS file_revision, v.storage_filename IS NOT NULL AS file_stored'
      : includePreview && d.key === 'document'
        ? `, ${t('filename')} AS file_name, ${t('mime')} AS file_mime, ${t('size')} AS file_size, ${t('storage_filename')} IS NOT NULL AS file_stored`
        : '';
    const rows: any[] = await this.sequelize.query(
      `SELECT t.id, ${t(d.statusCol)} AS status, ${t(cfg.codeCol)} AS code,
              ${t(cfg.nameCol)} AS name, ${t(d.versionCol)} AS version,
              ${project ?? 'NULL'} AS project_id, p.name AS project_name,
              ${projectCols.has('code') ? 'p.code' : 'NULL'} AS project_code,
              ${owner ?? 'NULL'} AS submitted_by, u.name AS submitted_by_name,
              COALESCE(a.requested_at, ${updated}) AS since, a.entity_id AS requested${fileFields}${revisionFields}
         FROM ${q(d.table)} t
         ${
           drawing
             ? `LEFT JOIN drawing_revisions v ON v.id = (
           SELECT rev.id FROM drawing_revisions rev WHERE rev.drawing_id = t.id
            ORDER BY rev.created_at DESC, rev.id DESC LIMIT 1
         )`
             : ''
         }
         ${design ? 'LEFT JOIN document_types dt ON dt.id = t.document_type_id' : ''}
         LEFT JOIN document_approval_requests a ON a.entity_type = :type AND ${approvalText('a.entity_id')} = ${approvalText('t.id')}
           ${fileRequest ? '' : `AND (${approvalText('a.source_status')} <=> ${approvalText(t(d.statusCol))})`}
         ${project ? `LEFT JOIN projects p ON ${approvalText('p.id')} = ${approvalText(project)}` : 'LEFT JOIN projects p ON 1 = 0'}
         LEFT JOIN users u ON ${approvalText('u.id')} = ${approvalText(owner)}
        WHERE ((a.entity_id IS NOT NULL ${fileRequest ? `AND ${currentFileApproval}` : ''})
          OR (${fileRequest ? 'a.entity_id IS NULL AND ' : ''}LOWER(${t(d.statusCol)}) IN (:states) AND NOT EXISTS (
            SELECT 1 FROM document_reviews r
             WHERE r.entity_type = :type AND ${approvalText('r.entity_id')} = ${approvalText('t.id')}
               AND r.created_at >= ${updated})))
          ${has(d.deletedCol ?? 'deleted_at') ? `AND t.${q(d.deletedCol ?? 'deleted_at')} IS NULL` : ''}
          ${d.rowsWhere ? `AND t.id IN (SELECT id FROM ${q(d.table)} WHERE ${d.rowsWhere})` : ''}
          ${scope && restrictedProjects.length ? `AND (${scope} IS NULL OR ${scope} NOT IN (:restrictedProjects))` : ''}
          ${has('document_type_id') && hiddenTypes.length ? 'AND (t.document_type_id IS NULL OR LOWER(t.document_type_id) NOT IN (:hiddenTypes))' : ''}
          ${
            design
              ? `AND (COALESCE(dt.code, '') <> '${CONCEPT_DESIGN_02_CODE}' OR NOT EXISTS (
            SELECT 1 FROM documents older WHERE ${relatedConcept}
              AND (older.created_at > t.created_at OR (older.created_at = t.created_at AND older.id > t.id))
          ))`
              : ''
          }
        ORDER BY since ASC
        LIMIT 500`,
      {
        replacements: { states, type: d.key, restrictedProjects, hiddenTypes },
        type: QueryTypes.SELECT,
      },
    );
    return rows.map((r) => {
      const storedVersion = r.version ?? (drawing ? r.revision_label : null);
      const v =
        storedVersion == null
          ? NaN
          : parseInt(String(storedVersion).replace(/^[vr]/i, ''), 10);
      return {
        type: d.key,
        type_label: d.label,
        id: r.id,
        code:
          r.code ||
          (r.project_code ? `${cfg.prefix}-${r.project_code}` : cfg.prefix),
        name: r.name || d.label,
        version: Number.isFinite(v) ? v : null,
        ...(r.revision_label ? { revision_label: r.revision_label } : {}),
        status: r.requested ? 'pending_approval' : r.status,
        project_id: r.project_id,
        project_name: r.project_name,
        project_code: r.project_code,
        submitted_by: r.submitted_by,
        submitted_by_name: r.submitted_by_name,
        since: r.since,
        ...(r.file_stored
          ? {
              preview_file: {
                name: r.file_name ?? null,
                mime: r.file_mime ?? null,
                size: r.file_size ?? null,
                ...(r.file_revision ? { revision_id: r.file_revision } : {}),
              },
            }
          : {}),
      };
    });
  }

  /** Documents waiting for this user's review, oldest first. */
  async pending(actor: Actor, manage = false, includePreviews = true) {
    const rules = await this.policy.rules();
    const hiddenTypes = hiddenDocumentTypes(actor);
    const byDocument = new Map(
      rules.map((rule) => [`${rule.entity_type}:${rule.entity_id}`, rule]),
    );
    const eligibleTypes = new Set(
      rules
        .filter((rule) => assignedApprover(actor, rule))
        .map((rule) => rule.entity_type),
    );
    const out = (
      await Promise.all(
        DOC_TYPES.map(async (d) => {
          const offersPreview =
            includePreviews && (d.key === 'document' || d.key === 'drawing');
          const canRead =
            (eligibleTypes.has(d.key) || (manage && offersPreview)) &&
            LEVEL_RANK[await this.flow.levelOf(actor, d)] >= LEVEL_RANK.view;
          const canDecide = eligibleTypes.has(d.key) && canRead;
          if (!manage && !canDecide) return [];
          return (
            await this.pendingOf(d, hiddenTypes, offersPreview && canRead)
          ).flatMap((row) => {
            const rule =
              byDocument.get(`${d.key}:${row.id}`) ??
              byDocument.get(`${d.key}:`);
            const assigned = canDecide && assignedApprover(actor, rule);
            return manage || assigned ? [{ ...row, can_decide: assigned }] : [];
          });
        }),
      )
    ).flat();
    out.sort(
      (a, b) =>
        new Date(a.since ?? 0).getTime() - new Date(b.since ?? 0).getTime(),
    );
    return out;
  }

  async count(actor: Actor) {
    return { count: (await this.pending(actor, false, false)).length };
  }

  async submissions(actor: Actor) {
    const types = await this.sequelize.query<{ entity_type: string }>(
      'SELECT DISTINCT entity_type FROM document_approval_submissions WHERE submitted_by = :userId',
      { replacements: { userId: actor.id }, type: QueryTypes.SELECT },
    );
    const tracked = new Set(types.map(({ entity_type }) => entity_type));
    const results = await Promise.all(DOC_TYPES.filter(({ key }) => tracked.has(key)).map(async (d) => {
      if (LEVEL_RANK[await this.flow.levelOf(actor, d)] < LEVEL_RANK.view) return [];
      const rows = await this.submissionsOf(d, actor);
      return rows.map((row) => ({ ...row, type: d.key, type_label: d.label }));
    }));
    return results.flat().sort((a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime());
  }

  private async submissionsOf(d: DocType, actor: Actor) {
    const cols = await this.columns(d.table);
    if (!cols.has('id')) return [];
    const t = (col?: string) => col && cols.has(col) ? `t.${q(col)}` : 'NULL';
    const cfg = PENDING[d.key];
    const name = [cfg?.nameCol, TITLE_COL[d.key], d.nameCol, 'title', 'name'].find((col) => col && cols.has(col));
    const project = d.projectLevel ? 't.id' : t(d.projectCol ?? undefined);
    const deleted = d.deletedCol ?? 'deleted_at';
    const fileRequest = isFileApprovalType(d.key);
    const status = t(d.statusCol ?? (d.key === 'procurement-sheet' ? 'status' : undefined));
    const currentRequest = fileRequest
      ? currentFileApproval
      : `(${approvalText('a.source_status')} <=> ${approvalText(status)})`;
    const restrictedProjects = projectAccessContext.getStore()?.projectIds ?? [];
    const hiddenTypes = hiddenDocumentTypes(actor);
    return this.sequelize.query<SubmissionRow>(
      `SELECT t.id, ${t(cfg?.codeCol)} AS code, ${t(name)} AS name,
              ${project} AS project_id, p.name AS project_name, s.submitted_at,
              CASE
                WHEN a.entity_id IS NOT NULL AND ${currentRequest} THEN 'pending_approval'
                WHEN a.entity_id IS NOT NULL AND ${fileRequest ? 'TRUE' : 'FALSE'} THEN 'resubmit'
                ELSE COALESCE((
                  SELECT CASE review.action
                    WHEN 'approve' THEN 'approved' WHEN 'reject' THEN 'rejected'
                    WHEN 'revise' THEN 'revision_requested' WHEN 'archive' THEN 'archived'
                  END
                  FROM document_reviews review
                  WHERE review.entity_type = :type AND ${approvalText('review.entity_id')} = ${approvalText('t.id')}
                    AND review.created_at >= DATE_FORMAT(s.submitted_at, '%Y-%m-%d %H:%i:%s')
                  ORDER BY review.created_at DESC, review.id DESC LIMIT 1
                ), CASE
                  WHEN LOWER(${status}) IN (:pendingStates) THEN 'pending_approval'
                  WHEN LOWER(${status}) IN ('signed_off', 'for construction') THEN 'approved'
                  ELSE NULLIF(LOWER(${status}), '')
                END, 'submitted')
              END AS status
         FROM document_approval_submissions s
         JOIN ${q(d.table)} t ON ${approvalText('t.id')} = s.entity_id
         LEFT JOIN document_approval_requests a ON a.entity_type = s.entity_type AND a.entity_id = s.entity_id
         LEFT JOIN projects p ON ${approvalText('p.id')} = ${approvalText(project)}
        WHERE s.submitted_by = :userId AND s.entity_type = :type
          ${cols.has(deleted) ? `AND ${t(deleted)} IS NULL` : ''}
          ${restrictedProjects.length && project !== 'NULL' ? `AND (${project} IS NULL OR ${project} NOT IN (:restrictedProjects))` : ''}
          ${hiddenTypes.length && cols.has('document_type_id') ? 'AND (t.document_type_id IS NULL OR LOWER(t.document_type_id) NOT IN (:hiddenTypes))' : ''}`,
      {
        replacements: {
          userId: actor.id, type: d.key, restrictedProjects, hiddenTypes,
          pendingStates: cfg?.only ?? [...COMMON_PENDING, ...(cfg?.extra ?? [])],
        },
        type: QueryTypes.SELECT,
      },
    );
  }
}
