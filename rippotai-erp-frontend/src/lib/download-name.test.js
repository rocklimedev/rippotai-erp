import assert from 'node:assert/strict';
import { test } from 'node:test';
import { projectDownloadName, responseDownloadName } from './download-name.js';

test('formats project downloads and keeps the filename through the response handler', () => {
  const name = projectDownloadName({
    project: 'North Square', document: 'Working / Layout.pdf',
    date: '2026-11-30', version: 'v2',
  });
  assert.equal(name, 'North-Square_Working-Layout_2026-11-30_V2.pdf');
  assert.equal(responseDownloadName(`attachment; filename="${name}"`, 'layout.pdf'), name);
});

test('preserves the date and revision when names are long', () => {
  const name = projectDownloadName({
    project: 'P'.repeat(200), document: 'D'.repeat(200),
    date: '2026-11-29T20:00:00Z', version: 'A', source: 'export.xlsx',
  });
  assert.match(name, /_2026-11-30_A\.xlsx$/);
  assert.equal(responseDownloadName(`attachment; filename="${name}"`, 'export.xlsx'), name);
});
