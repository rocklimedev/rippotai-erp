import { ForbiddenException } from '@nestjs/common';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

export async function assertSiteRecceNotApproved(
  sequelize: Sequelize,
  id: string,
  transaction: Transaction,
): Promise<void> {
  const [approval] = await sequelize.query(
    `SELECT id FROM document_reviews
       WHERE entity_type = 'site-recce' AND entity_id = :id AND action = 'approve'
       LIMIT 1 FOR UPDATE`,
    { replacements: { id }, transaction, type: QueryTypes.SELECT },
  );
  if (approval) {
    throw new ForbiddenException('Approved Site Recces cannot be changed or deleted');
  }
}
