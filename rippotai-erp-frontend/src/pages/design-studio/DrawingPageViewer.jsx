import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/inos';
import { makeRevision, pageImage, releaseRevision } from './drawingDocketPdf';

function DrawingPage({ revision, number }) {
  const [image, setImage] = useState('');
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    let active = true;
    pageImage(revision, number - 1, 3000).then(
      (url) => {
        if (active) setImage(url);
      },
      () => {
        if (active) setImage(null);
      },
    );
    return () => {
      active = false;
      revision.cache.delete(number - 1 + '@3000');
    };
  }, [revision, number]);
  if (!image)
    return <p role="status">{image === null ? 'Page preview unavailable.' : 'Rendering page…'}</p>;
  return (
    <>
      <div className="ds-page-nav">
        <Button size="sm" disabled={zoom <= 1} onClick={() => setZoom(zoom - 0.5)}>
          Zoom out
        </Button>
        <Button size="sm" onClick={() => setZoom(1)}>
          Fit page
        </Button>
        <Button size="sm" disabled={zoom >= 4} onClick={() => setZoom(zoom + 0.5)}>
          Zoom in
        </Button>
      </div>
      <div className="ds-view-scroll">
        <img
          src={image}
          alt={'Drawing page ' + number}
          style={{ width: zoom * 100 + '%', height: zoom * 100 + '%' }}
        />
      </div>
    </>
  );
}

export default function DrawingPageViewer({ source, file, initialPage = 1, onClose }) {
  const dialog = useRef(null);
  const [revision, setRevision] = useState(source);
  const [number, setNumber] = useState(initialPage);
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (source) return;
    let active = true;
    let loaded;
    makeRevision(file, 1).then(
      (result) => {
        if (!active) return releaseRevision(result);
        loaded = result;
        setRevision(result);
      },
      () => {
        if (active) setRevision(null);
      },
    );
    return () => {
      active = false;
      if (loaded) releaseRevision(loaded);
    };
  }, [source, file]);
  const next = () => setNumber((n) => Math.min(revision.pages, n + 1));
  const previous = () => setNumber((n) => Math.max(1, n - 1));
  return (
    <dialog
      className="ds-page-viewer"
      ref={dialog}
      aria-label="Drawing preview"
      onCancel={onClose}
      onKeyDown={(e) => {
        if (!revision) return;
        if (e.key === 'ArrowLeft') previous();
        if (e.key === 'ArrowRight') next();
      }}
    >
      <div className="ds-page-nav">
        <strong>{source?.name || file?.name}</strong>
        {revision && (
          <>
            <Button size="sm" disabled={number === 1} onClick={previous}>
              Previous
            </Button>
            <span>
              Page {number} of {revision.pages}
            </span>
            <Button size="sm" disabled={number === revision.pages} onClick={next}>
              Next
            </Button>
          </>
        )}
        <Button size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
      {revision ? (
        <DrawingPage key={number} revision={revision} number={number} />
      ) : (
        <p role="status">{revision === null ? 'Preview unavailable.' : 'Opening PDF…'}</p>
      )}
    </dialog>
  );
}
