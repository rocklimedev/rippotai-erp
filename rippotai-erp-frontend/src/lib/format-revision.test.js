import assert from 'node:assert/strict';
import test from 'node:test';
import { formatRevision } from './format-revision.js';

test('formats numeric and legacy revisions without changing drawing codes', () => {
  for (const [input, expected] of [
    [0, 'Rev 0'], ['V1', 'Rev 1'], ['v12', 'Rev 12'], ['2', 'Rev 2'],
    ['R0', 'R0'], ['Rev 3', 'Rev 3'], ['Vendor', 'Vendor'], [null, ''],
  ]) assert.equal(formatRevision(input), expected);
});
