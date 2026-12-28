import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHistory, canReviewHistory, canRestoreHistory, getCurrentVersion, reviewRevisionLabel } from './history-data.js';

const drawing = {
  type: 'drawing',
  files: [
    { id: 'new', version: 'R1', current: true, created_at: '2026-12-20T10:00:00Z', filename: 'new.pdf', user_name: 'Ajay', remarks: 'Tender issue', status: 'For Construction' },
    { id: 'old', version: 'R0', created_at: '2026-12-18T10:00:00Z', filename: 'old.pdf', user_name: 'Megha', remarks: 'First issue' },
  ],
};
test('drawings display actual uploaded revision codes, details and linked reviews in chronological order', () => {
  const reviews = { reviews: [{ id: 'r', version: null, action: 'revise', created_at: '2026-12-19T10:00:00Z', user_name: 'Sagar', comment: 'Update dimensions' }] };
  const items = buildHistory({ type: 'drawing', id: 'd', ctx: drawing, reviews });
  assert.deepEqual(items.map((i) => [i.version, i.label]), [['R1', 'Current'], ['R0', 'Returned'], ['R0', 'Uploaded']]);
  assert.equal(items[0].user, 'Ajay');
  assert.match(items[0].note, /new.pdf.*Tender issue/);
  assert.match(items[0].note, /On Site/);
  assert.equal(items[1].comment, 'Update dimensions');
  assert.equal(items[2].file.id, 'old');
  assert.equal(getCurrentVersion({ files: [{ current: true, version: 0 }] }, {}), 0);
  assert.equal(reviewRevisionLabel({ version: null, created_at: '2026-12-01T00:00:00Z' }, 'drawing', drawing.files), null);
});

test('standard detail history retains saved copies, reviewer/date/comment, creation and native quote links', () => {
  const ctx = { type: 'quotation', version: 3, status: 'draft', created_at: '2026-12-01', updated_at: '2026-12-20', created_by: 'Creator' };
  const reviews = { reviews: [{ id: 'review', version: 2, action: 'approve', created_at: '2026-12-15', user_name: 'Approver', comment: 'Approved' }], revisions: [{ id: 'snapshot', version: 2, created_at: '2026-12-16', user_name: 'Editor' }] };
  const items = buildHistory({ type: 'quotation', id: 'q', ctx, reviews, extraItems: [{ key: 'native', version: 'Rev 1', label: 'Saved', at: '2026-12-05', href: '/procurement/quotations/q?version=1' }] });
  assert.deepEqual(items.map((i) => i.key), ['current', 'snap:snapshot', 'review:review', 'native', 'created']);
  assert.equal(items[1].href, '/projects/records/quotation/snapshot/snapshot?label=revision');
  assert.equal(items[1].snapshot.id, 'snapshot');
  assert.equal(items[1].note, 'Replaced by Rev 3');
  assert.equal(items[2].user, 'Approver');
  assert.equal(items[4].user, 'Creator');
});

test('BOQ saved copies retain their business revision label, earlier rows are retained', () => {
  const items = buildHistory({ type: 'boq', id: 'b', ctx: { type: 'boq', version: 4 }, reviews: { revisions: [{ id: 's', version: 9 }] }, earlier: [{ id: 'b3', version: 3 }, { id: 'b', version: 4 }] });
  assert.equal(items.find((i) => i.key === 'snap:s').version, 'Rev 4');
  assert.equal(items.filter((i) => i.key.startsWith('row:')).length, 1);
});

test('review and restore actions are guarded by fresh scoped capabilities and historical state', () => {
  const inputs = { type: 'drawing', caps: { canReview: true, level: 'edit' }, reviews: { canReview: true, reviews: [] }, currentFile: drawing.files[0] };
  assert.equal(canReviewHistory(inputs), true);
  assert.equal(canReviewHistory({ ...inputs, revisionId: 'old' }), false);
  assert.equal(canReviewHistory({ ...inputs, readOnly: true }), false);
  assert.equal(canReviewHistory({ ...inputs, pending: true }), false);
  assert.equal(canReviewHistory({ ...inputs, caps: { canReview: false } }), false);
  assert.equal(canReviewHistory({ ...inputs, currentFile: null }), false);
  assert.equal(canRestoreHistory(inputs), true);
  assert.equal(canRestoreHistory({ ...inputs, caps: { level: 'view' } }), false);
  assert.equal(canRestoreHistory({ ...inputs, locked: true }), false);
  assert.equal(canRestoreHistory({ ...inputs, type: 'boq', context: { status: 'approved' } }), false);
  assert.equal(canRestoreHistory({ ...inputs, readOnly: true }), false);
  assert.equal(canRestoreHistory({ ...inputs, type: 'site-recce', reviews: { reviews: [{ action: 'approve' }] } }), false);
});
