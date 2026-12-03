import type { Sequelize } from 'sequelize';
import { projectAccessContext } from '@/common/security/project-access';
import { WorkspaceService } from './workspace.service';

describe('Clients page project access', () => {
  const query = jest.fn();
  const service = new WorkspaceService({ query } as unknown as Sequelize);
  const access = { projectIds: ['restricted-project'], clientIds: ['restricted-client'] };

  beforeEach(() => query.mockReset());

  it('excludes hidden clients and project totals from the directory summary', async () => {
    await projectAccessContext.run(access, () => service.clientsSummary());

    expect(query).toHaveBeenCalledWith(
      expect.stringMatching(/p\.id NOT IN \(:projectIds\)[\s\S]*c\.id NOT IN \(:clientIds\)/),
      expect.objectContaining({ replacements: access }),
    );
  });

  it('blocks direct client overview requests for a hidden client', async () => {
    await expect(projectAccessContext.run(access, () => service.clientOverview('restricted-client')))
      .rejects.toThrow('Client not found');
    expect(query).not.toHaveBeenCalled();
  });

  it('uses only accessible projects to load a shared client’s documents and notes', async () => {
    query.mockResolvedValueOnce([{ id: 'shared-client' }])
      .mockResolvedValueOnce([{ id: 'visible-project' }])
      .mockResolvedValue([]);

    await projectAccessContext.run(access, () => service.clientOverview('shared-client'));

    expect(query).toHaveBeenNthCalledWith(2, expect.stringContaining('id NOT IN (:restrictedProjects)'),
      expect.objectContaining({ replacements: { id: 'shared-client', restrictedProjects: access.projectIds } }));
    expect(query).toHaveBeenNthCalledWith(3, expect.stringContaining('d.project_id IN (:ids)'),
      expect.objectContaining({ replacements: expect.objectContaining({ ids: ['visible-project'] }) }));
    expect(query).toHaveBeenLastCalledWith(expect.stringContaining('project_id NOT IN (:restrictedProjects)'),
      expect.objectContaining({ replacements: expect.objectContaining({ restrictedProjects: access.projectIds }) }));
  });
});
