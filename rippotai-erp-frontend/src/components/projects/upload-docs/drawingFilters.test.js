import assert from 'node:assert/strict';
import test from 'node:test';
import { drawingFilterData, drawingFilterOptions, EMPTY_DRAWING_FILTERS, matchesDrawingFilters, UNASSIGNED_AREA } from './drawingFilters.js';

test('matches uploader and inclusive date range against the same drawing revision', () => {
  const row = drawingFilterData({
    documentTypeId: 'electrical',
    documentType: { name: 'Electrical' },
    area: { name: 'Ground Floor' },
    revisions: [
      { uploadedBy: 'sam', uploadedByName: 'Sam', created_at: '2026-12-01' },
      { uploadedBy: 'ravi', uploadedByName: 'Ravi', created_at: '2026-12-04' },
    ],
  });
  const filters = { ...EMPTY_DRAWING_FILTERS, category: 'electrical', area: 'Ground Floor',
    uploader: 'sam', from: '2026-12-01', to: '2026-12-01' };

  assert.equal(matchesDrawingFilters(row, filters), true);
  assert.equal(matchesDrawingFilters(row, { ...filters, from: '2026-12-04', to: '2026-12-04' }), false);
  assert.equal(matchesDrawingFilters(row, { ...filters, category: 'plumbing' }), false);
  assert.equal(matchesDrawingFilters(row, { ...filters, area: 'First Floor' }), false);
});

test('uses the original upload on unversioned Design documents and supports unassigned areas', () => {
  const row = drawingFilterData({
    url: '/concept.pdf', uploadedBy: 'ravi', createdAt: '2026-12-01', updatedAt: '2026-12-04',
  }, { isDocument: true, categoryName: 'Concept' });

  assert.equal(matchesDrawingFilters(row, { ...EMPTY_DRAWING_FILTERS, area: UNASSIGNED_AREA,
    uploader: 'ravi', to: '2026-12-01', category: 'Concept' }), true);
  assert.equal(matchesDrawingFilters(row, { ...EMPTY_DRAWING_FILTERS, from: '2026-12-04' }), false);
});

test('collects all filter options from the same drawing records', () => {
  const rows = [
    drawingFilterData({
      documentType: { id: 'electrical', name: 'Electrical' },
      area: { name: 'Ground Floor' },
      revisions: [{ uploadedBy: 'sam', uploadedByName: 'Sam' }, { uploadedBy: 'sam' }],
    }),
    drawingFilterData({}),
  ];
  const configured = [{ id: 'plumbing', name: 'Plumbing' }];
  const expected = {
    uploaders: [['sam', 'Sam']],
    categories: [['electrical', 'Electrical'], ['plumbing', 'Plumbing']],
    areas: ['Ground Floor'],
  };
  assert.deepEqual(drawingFilterOptions(rows, configured), expected);
  assert.deepEqual(drawingFilterOptions(new Map(rows.entries()).values(), configured), expected);
});
