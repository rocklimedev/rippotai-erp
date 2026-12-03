import assert from 'node:assert/strict';
import { test } from 'node:test';
import { paletteModel } from './paletteModel.js';

test('lists common materials and spaces in saved order, with correct page numbers across index pages', () => {
  const spaces = [
    { name: 'Common materials', materials: [{ name: 'Wall paint', brand: 'Paint brand' }] },
    {
      name: 'Living room',
      materials: Array.from({ length: 12 }, (_, i) => ({ name: `Finish ${i + 1}` })),
    },
    {
      name: 'Entry',
      materials: [{ name: 'Stone', locationImage: 'plan', materialImage: 'stone' }],
    },
  ];
  const { pages, indexPages } = paletteModel({
    spaces,
    images: { plan: 'plan.jpg', stone: 'stone.jpg' },
  });
  const entries = indexPages.flatMap((sections) => sections.flatMap((section) => section.entries));
  assert.ok(indexPages.length > 1);
  assert.deepEqual(
    entries.map(({ title }) => title),
    pages.map(({ name }) => name),
  );
  assert.equal(entries[0].page, indexPages.length + 2);
  assert.equal(entries.at(-1).page, indexPages.length + pages.length + 1);
  assert.equal(pages.at(-1).image, 'stone.jpg');
  assert.equal(pages.at(-1).location, 'plan.jpg');
});
