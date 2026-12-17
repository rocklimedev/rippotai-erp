import { formatRevision } from '@/lib/format-revision';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { API_URL } from '../../lib/config';
import { requestResponse } from '../../lib/request-response';

const ext = (name) => name.split('.').pop().toLowerCase();
const safe = (s) => String(s).replace(/[^\x20-\x7e]/g, '-');
export const fmtDate = (iso) =>
  new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
const todayISO = () => new Date().toISOString().slice(0, 10);
const uid = (p) => p + '-' + Math.random().toString(36).slice(2, 9);
export const vLabel = (r) => formatRevision(r.label || r.n);

let pdfjsP, libP;
const pdfjs = () =>
  (pdfjsP ??= import('pdfjs-dist/legacy/build/pdf.mjs').then((m) => {
    m.GlobalWorkerOptions.workerSrc = workerUrl;
    return m;
  }));
const pdflib = () => (libP ??= import('pdf-lib'));

export async function pageImage(r, index, maxSide) {
  const ck = index + '@' + maxSide;
  if (r.kind === 'image') return r.url;
  if (r.cache.has(ck)) return r.cache.get(ck);
  const preview = (async () => {
    const doc = await r.doc;
    const page = await doc.getPage(index + 1);
    const base = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: maxSide / Math.max(base.width, base.height) });
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(vp.width));
    c.height = Math.max(1, Math.ceil(vp.height));
    await page.render({ canvas: c, viewport: vp }).promise;
    const url = c.toDataURL('image/jpeg', 0.9);
    if (url === 'data:,') throw new Error('Could not encode the drawing preview');
    return url;
  })();
  r.cache.set(ck, preview);
  try {
    return await preview;
  } catch (error) {
    r.cache.delete(ck);
    throw error;
  }
}

export async function buildPdf(sheets, withIndex) {
  const { PDFDocument, StandardFonts, rgb, degrees } = await pdflib();
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica);
  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  const green = rgb(0.098, 0.329, 0.231);
  const sources = new Map();

  if (withIndex) {
    const rows = [];
    sheets.forEach(({ label, revision }, i) => {
      const last = rows[rows.length - 1];
      if (last?.revId === revision.id) {
        last.to = i + 1;
        return;
      }
      rows.push({
        revId: revision.id,
        label,
        version: safe(vLabel(revision)),
        from: i + 1,
        to: i + 1,
      });
    });
    const header = (p) => {
      p.drawText('Drawing docket', { x: 40, y: 790, size: 22, font: bold, color: green });
      p.drawText('Drawing', { x: 40, y: 736, size: 10, font: bold, color: green });
      p.drawText('Revision', { x: 360, y: 736, size: 10, font: bold, color: green });
      p.drawText('Docket pages', { x: 440, y: 736, size: 10, font: bold, color: green });
      return 716;
    };
    let page = out.addPage([595, 842]);
    let y = header(page);
    for (const row of rows) {
      if (y < 60) {
        page = out.addPage([595, 842]);
        y = header(page);
      }
      page.drawText(safe(row.label).slice(0, 52), { x: 40, y, size: 11, font });
      page.drawText(row.version, { x: 360, y, size: 11, font: bold, color: green });
      page.drawText(row.from === row.to ? String(row.from) : `${row.from} - ${row.to}`, {
        x: 440,
        y,
        size: 11,
        font,
      });
      page.drawLine({
        start: { x: 40, y: y - 7 },
        end: { x: 555, y: y - 7 },
        thickness: 0.5,
        color: rgb(0.85, 0.89, 0.86),
      });
      y -= 22;
    }
  }

  for (const { entry: e, revision: r } of sheets) {
    if (r.kind === 'pdf') {
      let src = sources.get(r.id);
      if (!src) {
        src = await PDFDocument.load(r.bytes.slice(0));
        sources.set(r.id, src);
      }
      const [page] = await out.copyPages(src, [e.index]);
      page.setRotation(degrees((page.getRotation().angle + e.rotate) % 360));
      out.addPage(page);
    } else {
      const bytes = r.bytes.slice(0);
      const img = ext(r.name) === 'png' ? await out.embedPng(bytes) : await out.embedJpg(bytes);
      const PW = 1190,
        PH = 842;
      const s = Math.min(PW / img.width, PH / img.height);
      const w = img.width * s,
        h = img.height * s;
      const page = out.addPage([PW, PH]);
      page.drawImage(img, { x: (PW - w) / 2, y: (PH - h) / 2, width: w, height: h });
      if (e.rotate) page.setRotation(degrees(e.rotate));
    }
  }
  return out.save();
}

export function download(bytes, name) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function makeRevision(file, n) {
  const type = ext(file.name);
  const rev = {
    id: uid('r'),
    n,
    name: file.name,
    date: todayISO(),
    pages: 1,
    bytes: null,
    url: null,
    doc: null,
    cache: new Map(),
  };
  if (type === 'pdf') {
    rev.kind = 'pdf';
    rev.bytes = await file.arrayBuffer();
    const m = await pdfjs();
    const doc = await m.getDocument({ data: rev.bytes.slice(0), isEvalSupported: false }).promise;
    rev.pages = doc.numPages;
    rev.doc = doc;
  } else if (['png', 'jpg', 'jpeg'].includes(type)) {
    rev.kind = 'image';
    rev.bytes = await file.arrayBuffer();
    rev.url = URL.createObjectURL(file);
  } else {
    throw new Error('Choose a PDF, PNG or JPG file');
  }
  return rev;
}

export async function loadProjectDrawing({ drawing, source }, signal) {
  const filename = source.filename || source.storageFilename || source.storage_filename || '';
  if (!['pdf', 'png', 'jpg', 'jpeg'].includes(ext(filename))) return null;
  try {
    const url = `${API_URL}/drawings/${encodeURIComponent(drawing.id)}/revisions/${encodeURIComponent(source.id)}/download`;
    const response = await requestResponse(url, { signal });
    if (!response.ok) throw new Error(`Drawing download returned ${response.status}`);
    const blob = await response.blob();
    const revision = await makeRevision(new File([blob], filename, { type: blob.type }), 1);
    revision.label = source.revision;
    revision.n = Number(/^V?(\d+)$/i.exec(source.revision || '')?.[1] ?? 1);
    revision.date = source.issueDate || revision.date;
    return {
      id: uid('d'),
      number: drawing.drawingNumber || '',
      name: drawing.title || filename,
      sourceDrawing: drawing,
      included: true,
      activeId: null,
      revisions: [revision],
    };
  } catch (error) {
    if (!signal.aborted) console.error(error);
    return null;
  }
}

export function releaseRevision(revision) {
  if (revision.url) URL.revokeObjectURL(revision.url);
  if (revision.doc) revision.doc.destroy().catch(console.error);
}
