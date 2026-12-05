import { useEffect, useRef, useState } from 'react';
import { EmptyState } from '@/components/inos';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import './drawings.css';

export default function DrawingPdfPreview({ bytes, title }) {
  const viewerRef = useRef(null);
  const [pdf, setPdf] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    let loadingTask;

    async function load() {
      try {
        const [{ getDocument, GlobalWorkerOptions }, data] = await Promise.all([
          import('pdfjs-dist/legacy/build/pdf.mjs'),
          bytes.arrayBuffer(),
        ]);
        if (!active) return;
        GlobalWorkerOptions.workerSrc = workerUrl;
        loadingTask = getDocument({ data, isEvalSupported: false });
        const document = await loadingTask.promise;
        if (active) setPdf(document);
      } catch {
        if (active) setError(true);
      }
    }

    load();
    return () => {
      active = false;
      loadingTask?.destroy().catch(() => {});
    };
  }, [bytes]);

  if (error) {
    return <EmptyState title="Preview unavailable" text="Could not display this PDF. Download the file to open it." />;
  }

  if (!pdf) return <p role="status">Loading PDF preview…</p>;

  return (
    <div
      className="ds-pdf-preview"
      ref={viewerRef}
      role="region"
      aria-label={`${title || 'PDF preview'}, ${pdf.numPages} pages`}
      tabIndex={0}
    >
      {Array.from({ length: pdf.numPages }, (_, index) => (
        <PdfPage key={index + 1} pdf={pdf} pageNumber={index + 1} viewerRef={viewerRef} />
      ))}
    </div>
  );
}

function PdfPage({ pdf, pageNumber, viewerRef }) {
  const pageRef = useRef(null);
  const canvasRef = useRef(null);
  const [page, setPage] = useState(null);
  const [nearViewport, setNearViewport] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => setNearViewport(entry.isIntersecting),
      { root: viewerRef.current, rootMargin: '300px 0px' },
    );
    observer.observe(pageRef.current);
    return () => observer.disconnect();
  }, [viewerRef]);

  useEffect(() => {
    let active = true;
    pdf.getPage(pageNumber).then(
      (result) => { if (active) setPage(result); },
      () => { if (active) setError(true); },
    );
    return () => { active = false; };
  }, [pdf, pageNumber]);

  useEffect(() => {
    if (!page || !nearViewport || error) return;
    const canvas = canvasRef.current;
    let active = true;
    let renderTask;

    async function render() {
      try {
        const { width, height } = page.getViewport({ scale: 1 });
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        const scale = Math.min(
          (canvas.parentElement.clientWidth * pixelRatio) / width,
          2400 / Math.max(width, height),
        );
        const viewport = page.getViewport({ scale });
        canvas.width = Math.max(1, Math.ceil(viewport.width));
        canvas.height = Math.max(1, Math.ceil(viewport.height));
        renderTask = page.render({ canvas, viewport });
        await renderTask.promise;
      } catch {
        if (active) setError(true);
      }
    }

    render();
    return () => {
      active = false;
      renderTask?.cancel();
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [page, nearViewport, error]);

  const viewport = page?.getViewport({ scale: 1 });
  return (
    <div
      ref={pageRef}
      className="ds-pdf-page"
      style={{ aspectRatio: viewport ? `${viewport.width} / ${viewport.height}` : '1 / 1' }}
    >
      {error && <p>Could not display page {pageNumber}.</p>}
      {nearViewport && page && !error && (
        <canvas ref={canvasRef} role="img" aria-label={`Page ${pageNumber}`} />
      )}
    </div>
  );
}
