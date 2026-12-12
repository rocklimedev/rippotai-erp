import { approvalText } from '../doc-flow/approval-sql';
import {
  COMMAND_CENTER_REVIEW_TYPES,
  DOC_TYPES,
} from '../doc-flow/doc-registry';

function snapshotsFor(type: string, row: string) {
  return `FROM document_snapshots ss
    WHERE ss.entity_type = '${type}' AND ${approvalText('ss.entity_id')} = ${approvalText(`${row}.id`)}`;
}

export function generatedFileSnapshotVersion(type: string, row: string) {
  return `(SELECT MAX(ss.version) + 1 ${snapshotsFor(type, row)})`;
}

// Match the review projection used by the document list. A native final state
// can qualify when there is no review history, but cannot override a review.
export function generatedFileApproved(
  type: string,
  row: string,
  finalized = 'FALSE',
) {
  const document = DOC_TYPES.find(({ key }) => key === type)!;
  const commandCenter = COMMAND_CENTER_REVIEW_TYPES.has(type);
  const id = approvalText(`${row}.id`);
  const status = document.statusCol ? `${row}.${document.statusCol}` : 'NULL';
  const version = commandCenter
    ? generatedFileSnapshotVersion(type, row)
    : document.versionCol
      ? `${row}.${document.versionCol}`
      : 'NULL';

  return `(NOT EXISTS (
    SELECT 1 FROM document_approval_requests ar
    WHERE ar.entity_type = '${type}' AND ${approvalText('ar.entity_id')} = ${id}
      AND (${approvalText('ar.source_status')} <=> ${approvalText(status)})
  ) AND COALESCE((
    SELECT review.action = 'approve'
      AND (${version} IS NULL OR review.version IS NULL OR ${version} = review.version)
      AND NOT EXISTS (SELECT 1 ${snapshotsFor(type, row)} AND ss.created_at > review.created_at)
    FROM document_reviews review
    WHERE review.entity_type = '${type}' AND ${approvalText('review.entity_id')} = ${id}
    ORDER BY review.created_at DESC, ${commandCenter ? 'review.version DESC, ' : ''}review.id DESC LIMIT 1
  ), (${finalized})))`;
}
