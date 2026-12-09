import test from 'node:test';
import assert from 'node:assert/strict';
import { CONCEPT_DESIGN_02, designRevisionLabel, stackDesignRevisions } from './design-revisions.js';

test('stacks earlier Concept Design 02 files and uses the newest record for review', () => {
  const first = { id: 'a', typeCode: CONCEPT_DESIGN_02, projectId: 'p', createdAt: '2026-12-01', version: 'V1' };
  const latest = { ...first, id: 'b', createdAt: '2026-12-02', version: 'V2', status: 'submitted' };
  const otherProject = { ...first, id: 'c', projectId: 'q' };
  const alternateDesign = { ...first, id: 'd', typeCode: 'DES_DETAILS' };
  const rows = stackDesignRevisions([latest, first, otherProject, alternateDesign]);
  assert.deepEqual(rows.map(({ id, revisionLabel }) => [id, revisionLabel]), [['b', 'R2'], ['c', 'R0'], ['d', 'R0']]);
  assert.deepEqual(rows[0].revisionStack.map((row) => [row.id, designRevisionLabel(row.version, row.revisionOffset)]), [['b', 'R2'], ['a', 'R0']]);
  assert.equal(designRevisionLabel('V1', rows[0].revisionOffset), 'R1');
});
