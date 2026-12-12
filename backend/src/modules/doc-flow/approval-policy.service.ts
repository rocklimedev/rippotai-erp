import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { DOC_TYPES, docType } from './doc-registry';

const APPROVAL_ROLES: readonly string[] = [
  'ADMIN',
  'SUPERADMIN',
  'PRINCIPAL_ARCHITECT',
  'DEVELOPER',
];

export function hasApprovalRole(roleName?: string | null) {
  return !!roleName && APPROVAL_ROLES.includes(roleName.toUpperCase());
}

export type ApprovalActor = {
  id: string;
  roleId?: string | null;
  roleName?: string | null;
};
export type ApprovalRule = {
  entity_type: string;
  entity_id: string;
  role_id: string;
  user_id: string | null;
};

export function assignedApprover(actor: ApprovalActor, rule?: ApprovalRule) {
  return (
    !!rule &&
    hasApprovalRole(actor.roleName) &&
    rule.role_id === actor.roleId &&
    (!rule.user_id || rule.user_id === actor.id)
  );
}

@Injectable()
export class ApprovalPolicyService {
  constructor(private readonly sequelize: Sequelize) {}

  rules() {
    return this.sequelize.query<ApprovalRule>(
      'SELECT entity_type, entity_id, role_id, user_id FROM document_approval_rules',
      { type: QueryTypes.SELECT },
    );
  }

  async mayDecide(actor: ApprovalActor, type: string, id = '') {
    if (!actor.roleId || !hasApprovalRole(actor.roleName)) return false;
    const [rule] = await this.sequelize.query<ApprovalRule>(
      `SELECT entity_type, entity_id, role_id, user_id FROM document_approval_rules
       WHERE entity_type = :type AND entity_id IN ('', :id) ORDER BY entity_id DESC LIMIT 1`,
      { replacements: { type, id }, type: QueryTypes.SELECT },
    );
    return assignedApprover(actor, rule);
  }

  async assertDecision(actor: ApprovalActor, type: string, id?: string) {
    if (!(await this.mayDecide(actor, type, id)))
      throw new ForbiddenException(
        'Only the assigned approver can make this decision.',
      );
  }

  async latestProjectRecord(type: string, projectId: string) {
    const document = docType(type);
    if (!document?.projectCol) return undefined;
    const [row] = await this.sequelize.query<{ id: string }>(
      `SELECT id FROM \`${document.table}\` WHERE \`${document.projectCol}\` = :projectId
       ${document.deletedCol ? 'AND \`' + document.deletedCol + '\` IS NULL' : ''}
       ORDER BY created_at DESC, id DESC LIMIT 1`,
      { replacements: { projectId }, type: QueryTypes.SELECT },
    );
    return row?.id;
  }

  async settings() {
    const [rules, roles, users] = await Promise.all([
      this.rules(),
      this.sequelize.query(
        'SELECT id, name FROM roles WHERE UPPER(name) IN (:approvalRoles) ORDER BY name',
        {
          type: QueryTypes.SELECT,
          replacements: { approvalRoles: APPROVAL_ROLES },
        },
      ),
      this.sequelize.query(
        'SELECT id, name, role_id FROM users WHERE is_active = 1 ORDER BY name',
        { type: QueryTypes.SELECT },
      ),
    ]);
    return {
      types: DOC_TYPES.map(({ key, label }) => ({ key, label })),
      rules,
      roles,
      users,
    };
  }

  async set(
    type: string,
    roleId: string | null,
    userId: string | null,
    id = '',
  ) {
    const document = docType(type);
    if (!document) throw new BadRequestException('Unknown document type.');
    await this.sequelize.transaction(async (transaction) => {
      const options = {
        replacements: { type, id, roleId, userId },
        transaction,
      };
      if (!roleId) {
        if (userId) throw new BadRequestException('Select a role first.');
        await this.sequelize.query(
          'DELETE FROM document_approval_rules WHERE entity_type = :type AND entity_id = :id',
          options,
        );
        return;
      }
      if (id) {
        const [row] = await this.sequelize.query(
          'SELECT id FROM `' +
            document.table +
            '` WHERE id = :id' +
            (document.deletedCol
              ? ' AND `' + document.deletedCol + '` IS NULL'
              : ''),
          { ...options, type: QueryTypes.SELECT },
        );
        if (!row) throw new BadRequestException('Select an existing document.');
      }
      const [role] = await this.sequelize.query(
        'SELECT id FROM roles WHERE id = :roleId AND UPPER(name) IN (:approvalRoles) FOR UPDATE',
        {
          ...options,
          type: QueryTypes.SELECT,
          replacements: {
            ...options.replacements,
            approvalRoles: APPROVAL_ROLES,
          },
        },
      );
      if (!role)
        throw new BadRequestException('Select an eligible approval role.');
      if (userId) {
        const [user] = await this.sequelize.query(
          'SELECT id FROM users WHERE id = :userId AND role_id = :roleId AND is_active = 1 FOR UPDATE',
          { ...options, type: QueryTypes.SELECT },
        );
        if (!user)
          throw new BadRequestException(
            'Select an active user in the assigned role.',
          );
      }
      await this.sequelize.query(
        'INSERT INTO document_approval_rules (entity_type, entity_id, role_id, user_id) VALUES (:type, :id, :roleId, :userId) ON DUPLICATE KEY UPDATE role_id = VALUES(role_id), user_id = VALUES(user_id)',
        options,
      );
    });
  }
}
