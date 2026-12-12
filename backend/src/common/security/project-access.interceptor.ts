import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/sequelize';
import { Observable } from 'rxjs';
import {
  Op,
  QueryTypes,
  type FindOptions,
  type Model,
  type ModelStatic,
} from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import {
  assertClientAccess,
  assertProjectAccess,
  excludeRestrictedIds,
  isProjectAccessExempt,
  projectAccessContext,
  protectedProjectRoleSql,
} from './project-access';

@Injectable()
export class ProjectAccessInterceptor
  implements NestInterceptor, OnApplicationBootstrap
{
  constructor(@InjectConnection() private readonly db: Sequelize) {}

  onApplicationBootstrap() {
    for (const registeredModel of this.db.modelManager.models) {
      const model = registeredModel as unknown as ModelStatic<Model>;
      const table = model.tableName;
      const projectField = Object.entries(model.getAttributes()).find(
        ([name, attribute]) => (attribute.field ?? name) === 'project_id',
      )?.[0];
      const filter = (options: FindOptions) => {
        const access = projectAccessContext.getStore();
        if (!access) return;
        const condition =
          table === 'projects'
            ? excludeRestrictedIds('id', access.projectIds)
            : table === 'clients'
              ? excludeRestrictedIds('id', access.clientIds)
              : projectField
                ? excludeRestrictedIds(projectField, access.projectIds, true)
                : undefined;
        if (condition)
          options.where = { [Op.and]: [options.where ?? {}, condition] };
      };
      if (projectField || table === 'projects' || table === 'clients') {
        model.addHook('beforeFind', filter);
        model.addHook('beforeCount', filter);
        model.addHook('beforeBulkUpdate', filter);
        model.addHook('beforeBulkDestroy', filter);
      }
      if (projectField) {
        model.addHook('beforeSave', (record) =>
          assertProjectAccess(record.get(projectField)),
        );
        model.addHook('beforeBulkCreate', (records) => {
          for (const record of records)
            assertProjectAccess(record.get(projectField));
        });
      }
    }
  }

  async intercept(context: ExecutionContext, next: CallHandler) {
    if (context.getType() !== 'http') return next.handle();
    const request = context.switchToHttp().getRequest();
    const userId = request.user?.id;
    if (
      !userId ||
      !Array.isArray(request.user.permissions) ||
      isProjectAccessExempt(request.user.roleName)
    )
      return next.handle();

    const rows = await this.db.query<{
      project_id: string;
      client_id: string | null;
    }>(
      `SELECT r.project_id, p.client_id
         FROM project_user_restrictions r
         JOIN projects p ON p.id = r.project_id
        WHERE r.user_id = :userId AND r.allowed = 0
          AND NOT EXISTS (
            SELECT 1 FROM team_members tm
             WHERE tm.owner_type = 'PROJECT' AND tm.owner_id = r.project_id
               AND tm.user_id = r.user_id AND tm.deleted_at IS NULL
               AND ${protectedProjectRoleSql}
          )`,
      { replacements: { userId }, type: QueryTypes.SELECT },
    );
    if (!rows.length) return next.handle();

    const projectIds = rows.map((row) => row.project_id.toLowerCase());
    const clientIds = [
      ...new Set(rows.flatMap((row) => (row.client_id ? [row.client_id] : []))),
    ];
    const shared = clientIds.length
      ? await this.db.query<{ client_id: string }>(
          `SELECT DISTINCT client_id FROM projects
            WHERE client_id IN (:clientIds) AND id NOT IN (:projectIds)
              AND deleted_at IS NULL`,
          { replacements: { clientIds, projectIds }, type: QueryTypes.SELECT },
        )
      : [];
    const sharedIds = new Set(shared.map((row) => row.client_id));
    const access = {
      projectIds,
      clientIds: clientIds
        .filter((id) => !sharedIds.has(id))
        .map((id) => id.toLowerCase()),
    };
    const route = request.route?.path ?? '';
    return new Observable((subscriber) =>
      projectAccessContext.run(access, () => {
        assertProjectAccess(request.params?.projectId);
        assertProjectAccess(
          request.body?.projectId ?? request.body?.project_id,
        );
        if (/(?:^|\/)projects\/:id(?:\/|$)/.test(route))
          assertProjectAccess(request.params.id);
        if (/(?:^|\/)clients\/:id(?:\/|$)/.test(route))
          assertClientAccess(request.params.id);
        return next.handle().subscribe(subscriber);
      }),
    );
  }
}
