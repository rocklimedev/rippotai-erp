export function parsePages(input, count) {
  if (!input.trim()) return [];
  const pages = new Set();
  for (const part of input.split(',')) {
    const match = part.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if (!match) throw new Error('Enter page numbers or ranges, for example 1-3, 5, 8.');
    const start = Number(match[1]);
    const end = Number(match[2] ?? match[1]);
    if (start < 1 || start > end || end > count) {
      throw new Error('Use ascending ranges between 1 and ' + count + '.');
    }
    for (let n = start; n <= end; n++) pages.add(n);
  }
  return [...pages].sort((a, b) => a - b);
}

export function pageRanges(pages) {
  const sorted = [...pages].sort((a, b) => a - b);
  const ranges = [];
  for (let i = 0; i < sorted.length; i++) {
    const first = sorted[i];
    while (sorted[i + 1] === sorted[i] + 1) i++;
    ranges.push(first === sorted[i] ? String(first) : first + '-' + sorted[i]);
  }
  return ranges.join(', ');
}

export async function extractPages(bytes, pages) {
  const { PDFDocument } = await import('pdf-lib');
  const source = await PDFDocument.load(bytes, { updateMetadata: false });
  const output = await PDFDocument.create();
  if (!pages.length) throw new Error('Select at least one page.');
  const copies = await output.copyPages(
    source,
    pages.map((n) => n - 1),
  );
  for (const page of copies) output.addPage(page);
  return output.save();
}
