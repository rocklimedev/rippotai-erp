import { Sequelize } from 'sequelize';
import { docType } from './doc-registry';
import { loadDocumentReviewStates } from './document-review-state';

it('binds project restrictions for reviews, snapshots, and pending approvals', async () => {
  const query = jest.fn().mockResolvedValue([]);
  const sequelize = { query } as unknown as Sequelize;

  await loadDocumentReviewStates(sequelize, docType('drawing')!, ['drawing-id'], ['restricted-id']);

  expect(query).toHaveBeenCalledTimes(3);
  for (const [sql, options] of query.mock.calls) {
    expect(sql).toContain('NOT IN (:restrictedProjects)');
    expect(options.replacements).toEqual({
      type: 'drawing',
      ids: ['drawing-id'],
      restrictedProjects: ['restricted-id'],
    });
  }
});
