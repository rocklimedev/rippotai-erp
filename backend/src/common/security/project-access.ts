import { AsyncLocalStorage } from 'node:async_hooks';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Op, type WhereOptions } from 'sequelize';

export interface ProjectAccess {
  projectIds: string[];
  clientIds: string[];
}

export const projectAccessContext = new AsyncLocalStorage<ProjectAccess>();

export const protectedProjectRoleSql =
  "LOWER(TRIM(REGEXP_REPLACE(tm.role_label, '[[:space:]]+', ' '))) IN ('project lead', 'principal architect')";

export function assertProjectAccess(projectId: unknown) {
  if (typeof projectId === 'string' &&
      projectAccessContext.getStore()?.projectIds.includes(projectId.toLowerCase())) {
    throw new ForbiddenException('You do not have access to this project');
  }
}

export function assertClientAccess(clientId: unknown) {
  if (typeof clientId === 'string' &&
      projectAccessContext.getStore()?.clientIds.includes(clientId.toLowerCase())) {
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
