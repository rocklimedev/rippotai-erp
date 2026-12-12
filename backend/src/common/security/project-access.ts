import { AsyncLocalStorage } from 'node:async_hooks';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Op, type WhereOptions } from 'sequelize';

export interface ProjectAccess {
  projectIds: string[];
  clientIds: string[];
}

export const projectAccessContext = new AsyncLocalStorage<ProjectAccess>();

export const PROJECT_ACCESS_EXEMPT_ROLES: readonly string[] = [
  'SUPERADMIN',
  'ADMIN',
  'PRINCIPAL_ARCHITECT',
];

export function isProjectAccessExempt(roleName?: string | null) {
  return PROJECT_ACCESS_EXEMPT_ROLES.includes(
    roleName?.trim().toUpperCase() ?? '',
  );
}

// REGEXP is available on MySQL and Percona Server 5.7.
export const protectedProjectRoleSql =
  "LOWER(tm.role_label) REGEXP '^[[:space:]]*(project[[:space:]]+lead|principal[[:space:]]+architect)[[:space:]]*$'";

export function assertProjectAccess(projectId: unknown) {
  if (
    typeof projectId === 'string' &&
    projectAccessContext
      .getStore()
      ?.projectIds.includes(projectId.toLowerCase())
  ) {
    throw new ForbiddenException('You do not have access to this project');
  }
}

export function assertClientAccess(clientId: unknown) {
  if (
    typeof clientId === 'string' &&
    projectAccessContext.getStore()?.clientIds.includes(clientId.toLowerCase())
  ) {
    throw new NotFoundException('Client not found');
  }
}

export function excludeRestrictedIds(
  field: string,
  ids: string[],
  nullable = false,
): WhereOptions | undefined {
  if (!ids.length) return undefined;
  const visible = { [field]: { [Op.notIn]: ids } };
  return nullable ? { [Op.or]: [visible, { [field]: null }] } : visible;
}
