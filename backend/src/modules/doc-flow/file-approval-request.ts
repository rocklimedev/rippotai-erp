import { ConflictException } from '@nestjs/common';
import { QueryTypes, Sequelize, Transaction } from 'sequelize';
import { approvalText } from './approval-sql';

export type FileApprovalType = 'document' | 'drawing';

export function isFileApprovalType(type: string): type is FileApprovalType {
  return type === 'document' || type === 'drawing';
}

// Match the submitted status and exclude edits made after the request.
export const currentFileApproval = `((${approvalText('a.source_status')} <=> ${approvalText('t.status')})
  AND (t.updated_at IS NULL OR t.updated_at <= a.requested_at))`;

export async function fileApprovalRequestState(
  db: Sequelize,
  type: FileApprovalType,
  id: string,
  transaction?: Transaction,
) {
  const table = type === 'document' ? 'documents' : 'drawings';
  const [request] = await db.query<{ state: 'pending' | 'resubmit' }>(
    `SELECT IF(${currentFileApproval}, 'pending', 'resubmit') AS state
     FROM document_approval_requests a JOIN ${table} t ON ${approvalText('t.id')} = ${approvalText('a.entity_id')}
     WHERE a.entity_type = :type AND a.entity_id = :id${transaction ? ' FOR UPDATE' : ''}`,
    { replacements: { type, id }, transaction, type: QueryTypes.SELECT },
  );
  return request?.state;
}

export async function markFileApprovalChanged(
  db: Sequelize,
  type: FileApprovalType,
  id: string,
  transaction: Transaction,
) {
  // Preserve the original request and invalidate it even for edits in the same second.
  await db.query(
    "UPDATE document_approval_requests SET source_status = '__file_updated__' WHERE entity_type = :type AND entity_id = :id",
    { replacements: { type, id }, transaction },
  );
}

export async function assertFileApprovalCurrent(
  db: Sequelize,
  type: FileApprovalType,
  id: string,
  transaction: Transaction,
) {
  if (
    (await fileApprovalRequestState(db, type, id, transaction)) === 'resubmit'
  )
    throw new ConflictException(
      'This file changed after submission. Send it for approval again.',
    );
}
