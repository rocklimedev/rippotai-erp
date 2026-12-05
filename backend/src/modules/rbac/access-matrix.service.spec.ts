import { AccessMatrixService } from './access-matrix.service';

describe('role access matrix', () => {
  const actor = {
    id: 'admin',
    roleName: 'SUPERADMIN',
    permissions: ['role-apps:update', 'role-permissions:assign', 'projects:read'],
  };

  function setup() {
    const transaction = { LOCK: { UPDATE: 'UPDATE' } };
    const roles = { findByPk: jest.fn().mockResolvedValue({ name: 'STAFF' }), findAll: jest.fn() };
    const permissions = {
      findAll: jest.fn().mockResolvedValue([{ id: 'p', resource: 'projects', action: 'read' }]),
    };
    const grants = { bulkCreate: jest.fn(), destroy: jest.fn(), findAll: jest.fn().mockResolvedValue([]) };
    const launcher = { findOrCreate: jest.fn(), destroy: jest.fn() };
    const apps = { findOrCreate: jest.fn() };
    const activity = { create: jest.fn() };
    const sequelize = { transaction: (fn: (value: typeof transaction) => unknown) => fn(transaction) };
    const cache = { invalidate: jest.fn() };
    const service = new AccessMatrixService(
      roles as any, permissions as any, grants as any, launcher as any,
      apps as any, activity as any, sequelize as any, cache as any,
    );
    return { service, grants, launcher, roles, cache };
  }

  it.each([true, false])('updates the Projects tile to %s without touching module grants', async (enabled) => {
    const { service, grants, launcher } = setup();
    await expect(service.setLauncherApp('staff', 'projects', enabled, actor))
      .resolves.toEqual({ on_launcher: enabled });
    expect(grants.findAll).not.toHaveBeenCalled();
    expect(grants.bulkCreate).not.toHaveBeenCalled();
    expect(enabled ? launcher.findOrCreate : launcher.destroy).toHaveBeenCalledWith(
      expect.objectContaining({ where: { role_id: 'staff', app_code: 'projects' } }),
    );
  });

  it('grants Projects module access without changing the launcher', async () => {
    const { service, grants, launcher } = setup();
    jest.spyOn(service, 'getForRole').mockResolvedValue({} as any);
    await service.setForRole('staff', { apps: { projects: 'view' } }, actor);
    expect(grants.bulkCreate).toHaveBeenCalledWith(
      [{ role_id: 'staff', permission_id: 'p', granted_by: 'admin' }],
      expect.anything(),
    );
    expect(launcher.findOrCreate).not.toHaveBeenCalled();
    expect(launcher.destroy).not.toHaveBeenCalled();
  });

  describe('importing permissions from another role', () => {
    const sourceId = '9f65d44f-5d43-4a95-8732-d83fa8ef407c';
    const targetId = 'd08e12de-b8e4-4f04-8b1e-813f9d4cc113';
    const reader = { ...actor, permissions: [...actor.permissions, 'role-permissions:read'] };

    function setupImport() {
      const fixture = setup();
      const source = { id: sourceId, name: 'SOURCE', frontend_route_restrictions: ['/projects/new'] };
      const target = { id: targetId, name: 'TARGET', update: jest.fn() };
      fixture.roles.findAll.mockResolvedValue([source, target]);
      fixture.grants.findAll.mockResolvedValue([
        { role_id: sourceId, permission_id: 'source-grant', permission: { resource: 'projects', action: 'read' } },
        { role_id: targetId, permission_id: 'target-grant', permission: { resource: 'projects', action: 'update' } },
      ]);
      return { ...fixture, source, target };
    }

    it('replaces target-only grants and copies source restrictions', async () => {
      const { service, grants, target, cache } = setupImport();
      const importer = { ...reader, permissions: [...reader.permissions, 'role-permissions:revoke'] };
      await expect(service.setForRole(targetId, { source_role_id: sourceId }, importer))
        .resolves.toEqual({ added: 1, removed: 1, changed: true });
      expect(grants.destroy).toHaveBeenCalledWith(expect.objectContaining({
        where: { role_id: targetId, permission_id: expect.any(Object) },
      }));
      expect(grants.bulkCreate).toHaveBeenCalledWith(
        [{ role_id: targetId, permission_id: 'source-grant', granted_by: importer.id }],
        expect.anything(),
      );
      expect(target.update).toHaveBeenCalledWith({
        frontend_route_restrictions: ['/projects/new'], document_type_access: {},
      }, expect.anything());
      expect(cache.invalidate).toHaveBeenCalledWith(targetId);
    });

    it('rejects a replacement without revoke access before writing', async () => {
      const { service, grants, target, cache } = setupImport();
      await expect(service.setForRole(targetId, { source_role_id: sourceId }, reader))
        .rejects.toThrow('role-permissions:revoke');
      expect(grants.destroy).not.toHaveBeenCalled();
      expect(grants.bulkCreate).not.toHaveBeenCalled();
      expect(target.update).not.toHaveBeenCalled();
      expect(cache.invalidate).not.toHaveBeenCalled();
    });
  });
});
