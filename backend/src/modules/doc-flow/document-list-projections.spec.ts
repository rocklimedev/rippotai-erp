import { Op } from 'sequelize';
import { PlanOfActionsService } from '../plan-of-action/plan-of-actions.service';
import { ProjectsService } from '../projects/projects.service';
import { ScopeOfWorkService } from '../scope-of-work/scope-of-work.service';

describe('Lean document list and project option requests', () => {
  it('loads Scope of Work rows with project names and without scope items', async () => {
    const service = Object.create(ScopeOfWorkService.prototype);
    const findAll = jest.fn().mockResolvedValue([]);
    service.scopeOfWorkModel = { findAll };

    await service.getAllScopeOfWork(true);
    expect(findAll).toHaveBeenLastCalledWith(expect.objectContaining({
      attributes: expect.arrayContaining(['id', 'projectId', 'status', 'version', 'updatedAt']),
      include: [{ association: 'project', attributes: ['id', 'name'], required: false }],
    }));

    await service.getAllScopeOfWork();
    expect(findAll.mock.lastCall?.[0].include[0].model.name).toBe('ScopeItem');
  });

  it('loads Plan of Action rows without joining phases or terms', async () => {
    const service = Object.create(PlanOfActionsService.prototype);
    const findAll = jest.fn().mockResolvedValue([]);
    service.planOfActionModel = { findAll };

    await service.findAll(true);
    expect(findAll).toHaveBeenLastCalledWith(expect.objectContaining({
      attributes: expect.arrayContaining(['id', 'project_id', 'title', 'status', 'updated_at']),
      include: [{ association: 'project', attributes: ['id', 'name'], required: false }],
    }));

    await service.findAll();
    expect(findAll.mock.lastCall?.[0].include.map((item: { association: string }) => item.association))
      .toEqual(['project', 'phases', 'terms_template']);
  });

  it('loads only project option fields and preserves archive filtering', async () => {
    const service = Object.create(ProjectsService.prototype);
    const findAll = jest.fn().mockResolvedValue([]);
    service.projectModel = { findAll };
    service.attachExecutionWork = jest.fn();

    await service.findAll({ optionsOnly: true });
    expect(findAll).toHaveBeenLastCalledWith({
      attributes: ['id', 'name'],
      where: { archived_at: { [Op.is]: null } },
      paranoid: true,
      order: [['name', 'ASC'], ['id', 'ASC']],
    });

    await service.findAll({ optionsOnly: true, includeArchived: true });
    expect(findAll.mock.lastCall?.[0].where).toEqual({});
    expect(service.attachExecutionWork).not.toHaveBeenCalled();
  });
});
