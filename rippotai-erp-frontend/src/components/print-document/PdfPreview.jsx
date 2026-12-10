import { useEffect, useRef, useState } from 'react';
import { EmptyState } from '@/components/inos';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import './pdf-preview.css';

export default function PdfPreview({ bytes, title, zoom = 1, rotation = 0, renderOverlay }) {
  const viewerRef = useRef(null);
  const [result, setResult] = useState(null);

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
        const pdf = await loadingTask.promise;
        if (active) setResult({ bytes, pdf });
      } catch {
        if (active) setResult({ bytes, error: true });
      }
    }

    load();
    return () => {
      active = false;
      loadingTask?.destroy().catch(() => {});
    };
  }, [bytes]);

  const current = result?.bytes === bytes ? result : null;
  if (current?.error) {
    return (
      <EmptyState
        title="Preview unavailable"
        text="Could not display this PDF. Download the file to open it."
      />
    );
  }

  if (!current) return <p role="status">Loading PDF preview…</p>;
  const { pdf } = current;

  return (
    <div
      className="pdf-preview"
      ref={viewerRef}
      role="region"
      aria-label={`${title || 'PDF preview'}, ${pdf.numPages} pages`}
      tabIndex={0}
    >
      {Array.from({ length: pdf.numPages }, (_, index) => (
        <PdfPage key={index + 1} pdf={pdf} pageNumber={index + 1} viewerRef={viewerRef} zoom={zoom} rotation={rotation} renderOverlay={renderOverlay} />
      ))}
    </div>
  );
}

function PdfPage({ pdf, pageNumber, viewerRef, zoom, rotation, renderOverlay }) {
  const pageRef = useRef(null);
  const canvasRef = useRef(null);
  const [page, setPage] = useState(null);
  const [nearViewport, setNearViewport] = useState(false);
  const [error, setError] = useState(false);
  const [displayWidth, setDisplayWidth] = useState(0);
  const maxSide = renderOverlay ? 6144 : 2400;

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setDisplayWidth(entry.contentRect.width));
    observer.observe(pageRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setNearViewport(entry.isIntersecting), {
      root: viewerRef.current,
      rootMargin: '300px',
    });
    observer.observe(pageRef.current);
    return () => observer.disconnect();
  }, [viewerRef]);

  useEffect(() => {
    let active = true;
    pdf.getPage(pageNumber).then(
      (result) => {
        if (active) setPage(result);
      },
      () => {
        if (active) setError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [pdf, pageNumber]);

  useEffect(() => {
    if (!page || !nearViewport || error || !displayWidth) return;
    const canvas = canvasRef.current;
    let active = true;
    let renderTask;

    async function render() {
      try {
        const pageRotation = (page.rotate + rotation) % 360;
        const { width, height } = page.getViewport({ scale: 1, rotation: pageRotation });
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        const scale = Math.min(
          (displayWidth * pixelRatio) / width,
          maxSide / Math.max(width, height),
        );
        const viewport = page.getViewport({ scale, rotation: pageRotation });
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
  }, [page, nearViewport, error, displayWidth, maxSide, rotation]);

  const viewport = page?.getViewport({ scale: 1, rotation: (page.rotate + rotation) % 360 });
  return (
    <div
      ref={pageRef}
      className="pdf-preview__page"
      style={{ width: `${zoom * 100}%`, aspectRatio: viewport ? `${viewport.width} / ${viewport.height}` : '1 / 1' }}
    >
      {error && <p>Could not display page {pageNumber}.</p>}
      {nearViewport && page && !error && (
        <canvas ref={canvasRef} role="img" aria-label={`Page ${pageNumber}`} />
      )}
      {page && !error && renderOverlay?.(pageNumber)}
    </div>
  );
}
