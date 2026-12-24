import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, degrees } from 'pdf-lib';
import { extractPages, pageRanges, parsePages } from './drawingExtraction.js';

test('ranges and thumbnail selections keep docket order without duplicates', () => {
  const pages = parsePages('8, 1–3, 2, 5-6', 8);
  assert.deepEqual(pages, [1, 2, 3, 5, 6, 8]);
  assert.equal(pageRanges(pages), '1-3, 5-6, 8');
  assert.deepEqual(parsePages('', 8), []);
});

test('invalid ranges are rejected before extraction', () => {
  for (const value of ['0', '2-1', '1,', '4.2', '3-100000000', '-2', 'abc']) {
    assert.throws(() => parsePages(value, 6));
  }
});

test('extracted pages preserve drawing sizes and rotation and leave the source intact', async () => {
  const docket = await PDFDocument.create();
  docket.addPage([1200, 840]);
  docket.addPage([420, 300]);
  docket.addPage([594, 841]).setRotation(degrees(90));
  const bytes = await docket.save();
  const pdf = await PDFDocument.load(await extractPages(bytes, [1, 3]));
  assert.deepEqual(pdf.getPages().map(p => [p.getWidth(), p.getHeight(), p.getRotation().angle]),
    [[1200, 840, 0], [594, 841, 90]]);
  assert.equal((await PDFDocument.load(bytes)).getPageCount(), 3);
  await assert.rejects(extractPages(bytes, []));
});
