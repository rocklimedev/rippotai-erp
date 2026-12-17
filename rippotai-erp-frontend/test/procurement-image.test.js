import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EDIT_COLUMNS,
  RECORD_COLUMNS,
  procurementColumnOrder,
} from '../src/components/procurement-sheet/columns.js';

test('legacy procurement sheets gain one image column without moving custom fields or totals', () => {
  const old = EDIT_COLUMNS.filter((key) => key !== 'imageUrl');
  old.splice(2, 0, 'custom-0');
  const sheet = { columnOrder: old, customFields: ['Finish'] };
  const edit = procurementColumnOrder(sheet);
  assert.deepEqual(
    edit.filter((key) => key !== 'imageUrl'),
    old,
  );
  assert.equal(edit[edit.indexOf('material') + 1], 'imageUrl');
  const record = procurementColumnOrder({ ...sheet, columnOrder: edit }, true);
  assert.deepEqual(
    record.filter((key) => key !== 'custom-0'),
    RECORD_COLUMNS,
  );
  assert.deepEqual(record.slice(-4), ['totalArea', 'quantity', 'price', 'amount']);
});
