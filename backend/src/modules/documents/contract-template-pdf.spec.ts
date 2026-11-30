import { PDFDocument, PDFName } from 'pdf-lib';
import { appendContractSignature, loadContractTemplate, prependContractNotes } from './contract-template-pdf';

describe('contract template PDFs', () => {
  it('keeps the original bytes when notes are blank', async () => {
    const template = await PDFDocument.create();
    template.addPage();
    const original = Buffer.from(await template.save());

    expect(await prependContractNotes(original, '  \n')).toBe(original);
  });

  it('places all notes pages before the original template pages in order', async () => {
    const template = await PDFDocument.create();
    template.addPage([100, 200]);
    template.addPage([300, 400]);
    const original = Buffer.from(await template.save());
    const notes = Array.from({ length: 50 }, (_, index) => `Note ${index + 1}`).join('\n');

    const output = await PDFDocument.load(await prependContractNotes(original, notes));

    expect(output.getPages().map((page) => page.getSize())).toEqual([
      { width: 595, height: 842 },
      { width: 595, height: 842 },
      { width: 100, height: 200 },
      { width: 300, height: 400 },
    ]);
  });

  it('rejects files that are not valid PDFs', async () => {
    await expect(loadContractTemplate(Buffer.from('invalid file'))).rejects.toThrow('valid, unlocked PDF');
  });

  it('adds the signature after the notes and template pages', async () => {
    const template = await PDFDocument.create();
    template.addPage([100, 200]);
    const withNotes = await prependContractNotes(Buffer.from(await template.save()), 'Project notes');
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aH9kAAAAASUVORK5CYII=';
    const signed = await appendContractSignature(withNotes, 'Alex Smith', 'account-1', new Date('2026-11-30T00:00:00Z'), png);
    const output = await PDFDocument.load(signed);

    expect(output.getPages().map((page) => page.getWidth())).toEqual([595, 100, 595]);
    expect(output.getPage(2).node.Resources()?.has(PDFName.of('XObject'))).toBe(true);
  });
});
