import type { Sequelize, Transaction } from 'sequelize';

export async function recordNativeSubmission(
  db: Sequelize,
  type: 'boq' | 'procurement-sheet' | 'work-order',
  id: string,
  userId: string,
  transaction: Transaction,
) {
  await db.query(
    `INSERT INTO document_approval_submissions (submitted_by, entity_type, entity_id, submitted_at)
     VALUES (:userId, :type, :id, CURRENT_TIMESTAMP(6))
     ON DUPLICATE KEY UPDATE submitted_at = VALUES(submitted_at)`,
    { replacements: { userId, type, id }, transaction },
  );
}
