import type { ExecutionContext } from '@nestjs/common';
import { defer, lastValueFrom, of } from 'rxjs';
import { Op } from 'sequelize';
import type { Sequelize } from 'sequelize-typescript';
import { ProjectAccessInterceptor } from './project-access.interceptor';
import { projectAccessContext } from './project-access';

describe('project access requests', () => {
  const user = { id: 'staff', permissions: ['projects:read'] };
  const context = (path: string, params: Record<string, string> = {}, roleName = 'STAFF') => ({
    getType: () => 'http',
    switchToHttp: () => ({ getRequest: () => ({ user: { ...user, roleName }, route: { path }, params }) }),
  }) as unknown as ExecutionContext;

  it.each(['SUPERADMIN', 'ADMIN', 'PRINCIPAL_ARCHITECT'])(
    'ignores existing project restrictions for %s',
    async (roleName) => {
      const query = jest.fn().mockResolvedValue([{ project_id: 'private', client_id: null }]);
      const service = new ProjectAccessInterceptor({ query } as unknown as Sequelize);
      const response = await service.intercept(
        context('/api/v1/projects/:id/document-hub', { id: 'private' }, roleName),
        { handle: () => of(projectAccessContext.getStore()) },
      );
      await expect(lastValueFrom(response)).resolves.toBeUndefined();
      expect(query).not.toHaveBeenCalled();
    },
  );

  it('blocks direct project routes before their handler runs', async () => {
    const service = new ProjectAccessInterceptor({
      query: jest.fn().mockResolvedValue([{ project_id: 'private', client_id: null }]),
    } as unknown as Sequelize);
    const handle = jest.fn(() => of(null));

    const response = await service.intercept(
      context('/api/v1/projects/:id/document-hub', { id: 'private' }),
      { handle },
    );
    await expect(lastValueFrom(response)).rejects.toThrow('You do not have access');
    expect(handle).not.toHaveBeenCalled();
  });

  it('scopes document reads and counts within the request and keeps shared clients visible', async () => {
    const model = {
      tableName: 'documents',
      getAttributes: () => ({ projectId: { field: 'project_id' } }),
      addHook: jest.fn(),
    };
    const service = new ProjectAccessInterceptor({
      modelManager: { models: [model] },
      query: jest.fn()
        .mockResolvedValueOnce([
          { project_id: 'private', client_id: 'shared-client' },
          { project_id: 'other-private', client_id: 'private-client' },
        ])
        .mockResolvedValueOnce([{ client_id: 'shared-client' }]),
    } as unknown as Sequelize);
    service.onApplicationBootstrap();

    const response = await service.intercept(context('/api/v1/documents'), {
      handle: () => defer(() => {
        for (const event of ['beforeFind', 'beforeCount']) {
          const hook = model.addHook.mock.calls.find(([name]) => name === event)![1];
          const options = { where: { status: 'approved' } };
          hook(options);
          expect(options.where).toEqual({
            [Op.and]: [
              { status: 'approved' },
              { [Op.or]: [
                { projectId: { [Op.notIn]: ['private', 'other-private'] } },
                { projectId: null },
              ] },
            ],
          });
        }
        return of(projectAccessContext.getStore());
      }),
    });
    await expect(lastValueFrom(response)).resolves.toEqual({
      projectIds: ['private', 'other-private'],
      clientIds: ['private-client'],
    });
    expect(projectAccessContext.getStore()).toBeUndefined();
  });
});
