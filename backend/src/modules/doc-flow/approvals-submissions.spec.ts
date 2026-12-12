import type { Sequelize } from 'sequelize-typescript';
import { projectAccessContext } from '@/common/security/project-access';
import { ApprovalsService } from './approvals.service';
import type { DocFlowService } from './doc-flow.service';

describe('My submissions', () => {
  it('queries the signed-in submitter and respects document and project access', async () => {
    const query = jest.fn().mockImplementation(async (sql, options) => {
      if (sql.startsWith('SELECT DISTINCT'))
        return [{ entity_type: 'drawing' }, { entity_type: 'document' }];
      if (sql.includes('information_schema')) {
        return ['id', 'drawing_number', 'title', 'project_id', 'status', 'updated_at', 'document_type_id']
          .map((c) => ({ c }));
      }
      expect(sql).toContain('s.submitted_by = :userId');
      expect(sql).toContain('t.`project_id` NOT IN (:restrictedProjects)');
      expect(sql).toContain('LOWER(t.document_type_id) NOT IN (:hiddenTypes)');
      expect(options.replacements).toMatchObject({
        userId: 'staff', type: 'drawing', restrictedProjects: ['private'], hiddenTypes: ['hidden'],
      });
      return [{ id: 'drawing', name: 'Floor plan', status: 'approved', submitted_at: new Date() }];
    });
    const flow = { levelOf: jest.fn(async (_actor, type) => type.key === 'drawing' ? 'view' : 'none') };
    const service = new ApprovalsService({ query } as unknown as Sequelize, flow as unknown as DocFlowService, null!);

    const rows = await projectAccessContext.run({ projectIds: ['private'], clientIds: [] }, () =>
      service.submissions({ id: 'staff', document_type_access: { hidden: 'none' } }),
    );

    expect(rows).toEqual([expect.objectContaining({ id: 'drawing', status: 'approved', type: 'drawing' })]);
    expect(query.mock.calls[0][1].replacements).toEqual({ userId: 'staff' });
    expect(query).toHaveBeenCalledTimes(3);
  });
});
