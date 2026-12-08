import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { API_URL } from '@/lib/config';
import { authenticatedFetch } from '@/lib/http-client';

const MAX_BYTES = 16 * 1024 * 1024;
const MAX_SIDE = 192;
const CONCURRENCY = 3;
const waiting = [];
let active = 0;

async function readPreviewBytes(response, signal) {
  if (Number(response.headers.get('content-length')) > MAX_BYTES) {
    await response.body?.cancel();
    return null;
  }
  const reader = response.body?.getReader();
  if (!reader) return null;
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) return new Blob(chunks, { type: response.headers.get('content-type') || '' });
      length += value.byteLength;
      if (length > MAX_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

async function renderPdf(blob, canvas, signal) {
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const data = await blob.arrayBuffer();
  signal.throwIfAborted();
  GlobalWorkerOptions.workerSrc = workerUrl;
  const task = getDocument({ data, isEvalSupported: false });
  const destroy = () => task.destroy().catch(() => {});
  signal.addEventListener('abort', destroy, { once: true });
  try {
    const pdf = await task.promise;
    const page = await pdf.getPage(1);
    const size = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: MAX_SIDE / Math.max(size.width, size.height) });
    canvas.width = Math.max(1, Math.ceil(viewport.width));
    canvas.height = Math.max(1, Math.ceil(viewport.height));
    await page.render({ canvas, viewport }).promise;
  } finally {
    signal.removeEventListener('abort', destroy);
    if (!signal.aborted) await destroy();
  }
}

export async function loadFileThumbnail({ path, kind, bytes }, signal) {
  if (Number(bytes) > MAX_BYTES) return null;
  if (active >= CONCURRENCY) await new Promise((resolve) => waiting.push(resolve));
  else active++;
  try {
    signal.throwIfAborted();
    const url = /^https?:\/\//i.test(path) ? path : `${API_URL}${path.startsWith('/') ? '' : '/'}${path}`;
    signal = AbortSignal.any([signal, AbortSignal.timeout(15000)]);
    const response = await authenticatedFetch(url, { signal });
    if (!response.ok) {
      await response.body?.cancel();
      return null;
    }
    const blob = await readPreviewBytes(response, signal);
    if (!blob) return null;

    const canvas = document.createElement('canvas');
    if (kind === 'pdf') {
      await renderPdf(blob, canvas, signal);
    } else {
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) return null;
      const image = await createImageBitmap(blob);
      try {
        const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        context.fillStyle = '#fff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
      } finally {
        image.close();
      }
    }
    signal.throwIfAborted();
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.84));
  } finally {
    const next = waiting.shift();
    if (next) next();
    else active--;
  }
}
