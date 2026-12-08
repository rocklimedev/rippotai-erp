const RED = '#d50025';
const pointsOf = (stroke) => stroke.points.split(' ').map((point) => point.split(',').map(Number));

export async function imageWithRedlines(blob, strokes, filename) {
  const image = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d');
  try {
    if (!context) throw new Error('This browser could not render the marked image.');
    context.drawImage(image, 0, 0);
  } finally {
    image.close();
  }
  const width = Math.max(3, Math.max(canvas.width, canvas.height) * 0.003);
  context.strokeStyle = RED;
  context.fillStyle = RED;
  context.lineWidth = width;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  for (const stroke of strokes) {
    const [[x, y], ...points] = pointsOf(stroke).map(([px, py]) => [
      px * canvas.width / 1000, py * canvas.height / 1000,
    ]);
    context.beginPath();
    context.arc(x, y, width / 2, 0, 2 * Math.PI);
    context.fill();
    context.beginPath();
    context.moveTo(x, y);
    for (const [px, py] of points) context.lineTo(px, py);
    context.stroke();
  }
  const mime = ['image/jpeg', 'image/png', 'image/webp'].includes(blob.type) ? blob.type : 'image/png';
  const marked = await new Promise((resolve) => canvas.toBlob(resolve, mime, 0.97));
  if (!marked) throw new Error('This browser could not export the marked image.');
  const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[marked.type];
  const originalExtension = filename.split('.').pop().toLowerCase().replace(/^jpeg$/, 'jpg');
  const savedName = originalExtension === extension ? filename : `${filename.replace(/\.[^.]+$/, '')}.${extension}`;
  return new File([marked], savedName, { type: marked.type });
}

export async function pdfWithRedlines(blob, strokes, filename) {
  const { PDFDocument, LineCapStyle, rgb } = await import('pdf-lib');
  const pdf = await PDFDocument.load(await blob.arrayBuffer(), { updateMetadata: false });
  const color = rgb(213 / 255, 0, 37 / 255);
  for (const stroke of strokes) {
    const page = pdf.getPage(stroke.page - 1);
    const { x, y, width, height } = page.getCropBox();
    const rotation = (page.getRotation().angle % 360 + 360) % 360;
    const thickness = Math.max(width, height) * 0.003;
    const points = pointsOf(stroke).map(([px, py]) => {
      const u = px / 1000;
      const v = py / 1000;
      const [horizontal, vertical] = {
        0: [u, 1 - v],
        90: [v, u],
        180: [1 - u, v],
        270: [1 - v, 1 - u],
      }[rotation] || [u, 1 - v];
      return { x: x + width * horizontal, y: y + height * vertical };
    });
    page.drawCircle({ ...points[0], size: thickness / 2, color });
    for (let index = 1; index < points.length; index++) {
      const start = points[index - 1];
      const end = points[index];
      if (start.x !== end.x || start.y !== end.y) {
        page.drawLine({ start, end, thickness, color, lineCap: LineCapStyle.Round });
      }
    }
  }
  return new File([await pdf.save()], /\.pdf$/i.test(filename) ? filename : `${filename}.pdf`, { type: 'application/pdf' });
}
