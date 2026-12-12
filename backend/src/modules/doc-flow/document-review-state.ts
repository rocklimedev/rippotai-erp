import { QueryTypes, Sequelize } from 'sequelize';
import { approvalText } from './approval-sql';
import {
  currentFileApproval,
  isFileApprovalType,
} from './file-approval-request';
import { COMMAND_CENTER_REVIEW_TYPES, type DocType } from './doc-registry';

const q = (name: string) => `\`${name}\``;

export async function loadDocumentReviewStates(
  sequelize: Sequelize,
  d: DocType,
  ids?: string[],
  restrictedProjects: string[] = [],
) {
  const type = d.key;
  const replacements = { type, ids, restrictedProjects };
  const scope = d.projectLevel ? 'id' : d.projectCol;
  const visible =
    scope && restrictedProjects.length
      ? `AND ${approvalText('entity_id')} IN (SELECT ${approvalText('id')} FROM ${q(d.table)}
         WHERE ${q(scope)} IS NULL OR ${q(scope)} NOT IN (:restrictedProjects))`
      : '';
  const filter = `${ids?.length ? 'AND entity_id IN (:ids)' : ''} ${visible}`;
  const fileVersion =
    type === 'drawing'
      ? '(SELECT v.revision FROM drawing_revisions v WHERE v.drawing_id = t.id ORDER BY v.created_at DESC, v.id DESC LIMIT 1)'
      : d.versionCol
        ? `t.${q(d.versionCol)}`
        : 'NULL';
  const fileDate =
    type === 'drawing'
      ? '(SELECT MAX(v.created_at) FROM drawing_revisions v WHERE v.drawing_id = t.id)'
      : 'NULL';
  const reviews: any[] = await sequelize.query(
    `SELECT r.entity_id, r.action, r.comment, r.created_at, r.version, u.name AS user_name, c.n,
            ${fileVersion} AS current_version, ${fileDate} AS file_created_at
       FROM document_reviews r
       JOIN (SELECT entity_id, COUNT(*) AS n
               FROM document_reviews WHERE entity_type = :type ${filter}
              GROUP BY entity_id) c
         ON c.entity_id = r.entity_id
       JOIN ${q(d.table)} t ON ${approvalText('t.id')} = ${approvalText('r.entity_id')}
       LEFT JOIN users u ON ${approvalText('u.id')} = ${approvalText('r.user_id')}
       WHERE r.entity_type = :type AND r.id = (
         SELECT r2.id FROM document_reviews r2
         WHERE r2.entity_type = r.entity_type AND r2.entity_id = r.entity_id
         ORDER BY r2.created_at DESC, ${COMMAND_CENTER_REVIEW_TYPES.has(type) ? 'r2.version DESC, ' : ''}r2.id DESC LIMIT 1
       )`,
    {
      replacements,
      type: QueryTypes.SELECT,
    },
  );
  const snaps: any[] = await sequelize.query(
    `SELECT entity_id, COUNT(*) AS n, MAX(version) AS v, MAX(created_at) AS at
       FROM document_snapshots WHERE entity_type = :type ${filter}
      GROUP BY entity_id`,
    {
      replacements,
      type: QueryTypes.SELECT,
    },
  );
  const out: Record<string, any> = {};
  const entry = (id: string) =>
    (out[id] ??= { reviews: 0, revisions: 0, state: null });
  for (const s of snaps) {
    const e = entry(s.entity_id);
    e.revisions = Number(s.n);
    e.snapshotVersion = Number(s.v) + 1;
    e.savedAt = s.at;
  }
  for (const r of reviews) {
    const e = entry(r.entity_id);
    e.reviews = Number(r.n);
    e.last = {
      action: r.action,
      comment: r.comment,
      at: r.created_at,
      by: r.user_name,
    };
    e.state = currentReviewState(
      COMMAND_CENTER_REVIEW_TYPES.has(type)
        ? { ...r, current_version: e.snapshotVersion }
        : r,
      e.savedAt,
    );
  }
  const fileRequest = isFileApprovalType(type);
  const pending = await sequelize.query<{
    entity_id: string;
    state: 'pending' | 'resubmit';
  }>(
    `SELECT a.entity_id, ${fileRequest ? `IF(${currentFileApproval}, 'pending', 'resubmit')` : "'pending'"} AS state
     FROM document_approval_requests a
     JOIN ${q(d.table)} t ON ${approvalText('t.id')} = ${approvalText('a.entity_id')}
     WHERE a.entity_type = :type ${ids?.length ? 'AND a.entity_id IN (:ids)' : ''}
       ${fileRequest ? '' : `AND (${approvalText('a.source_status')} <=> ${approvalText(d.statusCol ? `t.${q(d.statusCol)}` : 'NULL')})`}
       ${
         scope && restrictedProjects.length
           ? `AND (t.${q(scope)} IS NULL OR t.${q(scope)} NOT IN (:restrictedProjects))`
           : ''
       }`,
    { replacements, type: QueryTypes.SELECT },
  );
  for (const request of pending) entry(request.entity_id).state = request.state;
  return out;
}

export function currentReviewState(
  review: {
    action: string;
    version?: number | null;
    current_version?: string | number;
    created_at: string;
    file_created_at?: string;
  },
  snapshotAt?: string,
) {
  const current = /^v?(\d+)$/i.exec(String(review.current_version ?? ''))?.[1];
  if (
    (current !== undefined &&
      review.version != null &&
      Number(current) !== Number(review.version)) ||
    (review.file_created_at &&
      new Date(review.file_created_at) > new Date(review.created_at)) ||
    (review.action !== 'archive' &&
      snapshotAt &&
      new Date(snapshotAt) > new Date(review.created_at))
  )
    return 'revised';
  return review.action;
}
