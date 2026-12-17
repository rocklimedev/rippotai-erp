import { acquirePrivateImage } from '@/lib/private-image';

// Embed a small copy. Private preview URLs expire and cannot be used as workbook links.
export async function addProcurementImage(workbook, sheet, row, column, src) {
  const lease = acquirePrivateImage(src);
  try {
    const image = new Image();
    image.src = await lease.promise;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 144;
    const ctx = canvas.getContext('2d');
    const scale = 144 / Math.max(image.naturalWidth, image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    ctx.drawImage(image, (144 - width) / 2, (144 - height) / 2, width, height);
    const id = workbook.addImage({ base64: canvas.toDataURL('image/png'), extension: 'png' });
    row.height = Math.max(row.height || 0, 60);
    sheet.addImage(id, {
      tl: { col: column - 1 + 0.08, row: row.number - 1 + 0.05 },
      ext: { width: 72, height: 72 },
      editAs: 'oneCell',
    });
  } finally {
    lease.release();
  }
}
