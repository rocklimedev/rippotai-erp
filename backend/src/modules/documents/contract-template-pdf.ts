import { BadRequestException } from '@nestjs/common';
import { PDFDocument, PDFPage, StandardFonts } from 'pdf-lib';

export async function loadContractTemplate(bytes: Uint8Array) {
  try {
    const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
    if (pdf.getPageCount() > 0) return pdf;
  } catch {
    // Invalid and encrypted files cannot be used as templates.
  }
  throw new BadRequestException(
    'Choose a valid, unlocked PDF with at least one page.',
  );
}

export async function appendContractSignature(
  bytes: Buffer,
  name: string,
  accountId: string,
  signedAt: Date,
  signatureImage?: string | null,
) {
  const pdf = await loadContractTemplate(bytes);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  try {
    font.encodeText(name);
  } catch {
    throw new BadRequestException(
      'The signature contains characters this PDF font cannot display.',
    );
  }
  const page = pdf.addPage([595, 842]);
  page.drawText('Electronic signature', { x: 48, y: 784, size: 22.25, font });
  page.drawText(name, {
    x: 48,
    y: 742,
    size: 16.25,
    font,
    maxWidth: 499,
    lineHeight: 20,
  });
  if (signatureImage) {
    const image = signatureImage.startsWith('data:image/png;')
      ? await pdf.embedPng(signatureImage)
      : await pdf.embedJpg(signatureImage);
    page.drawImage(image, { x: 48, y: 674, ...image.scaleToFit(210, 46) });
  }
  page.drawText(
    `Signed on ${signedAt.toISOString()} (UTC)\nERP account ID: ${accountId}`,
    { x: 48, y: 650, size: 12.5, font, lineHeight: 20 },
  );
  return Buffer.from(await pdf.save());
}

export async function prependContractNotes(bytes: Buffer, notes: string) {
  if (!notes.trim()) return bytes;
  const pdf = await loadContractTemplate(bytes);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const body = notes.trim().replace(/\r\n?/g, '\n').replace(/\t/g, '    ');
  try {
    font.encodeText(body.replace(/\n/g, ''));
  } catch {
    throw new BadRequestException(
      'The notes contain characters this PDF font cannot display.',
    );
  }

  const margin = 48;
  const size = 12.5;
  const lineHeight = 18;
  let index = 0;
  let page: PDFPage;
  let y = 0;
  const writeLine = (line: string) => {
    if (y < margin) {
      page = pdf.insertPage(index++, [595, 842]);
      page.drawText(index === 1 ? 'Notes' : 'Notes (continued)', {
        x: margin,
        y: 842 - margin,
        size: 22.25,
        font: bold,
      });
      y = 842 - margin - 34;
    }
    if (line) page.drawText(line, { x: margin, y, size, font });
    y -= lineHeight;
  };

  const width = 595 - margin * 2;
  const fits = (line: string) => font.widthOfTextAtSize(line, size) <= width;
  for (const paragraph of body.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/ +/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (fits(candidate)) {
        line = candidate;
        continue;
      }
      if (line) writeLine(line);
      line = '';
      for (const character of word) {
        if (!fits(line + character)) {
          writeLine(line);
          line = '';
        }
        line += character;
      }
    }
    writeLine(line);
  }
  return Buffer.from(await pdf.save());
}
