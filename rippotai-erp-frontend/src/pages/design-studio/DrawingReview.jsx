import { useEffect, useRef, useState } from 'react';
import {
  Hand,
  Maximize,
  Minimize,
  Pencil,
  Redo2,
  RotateCw,
  Scan,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  useAddDrawingRevisionMutation,
  useGetDrawingRedlinesQuery,
  useSaveDrawingRedlinesMutation,
} from '@/api/documents/drawing.api';
import { useGetDocCapabilitiesQuery } from '@/api/doc-flow/doc-flow.api';
import { Button } from '@/components/inos';
import PdfPreview from '@/components/print-document/PdfPreview';
import { usePermission } from '@/hooks/use-permission';
import { toast } from 'sonner';
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_MB, requestErrorMessage } from '@/lib/upload-feedback';
import RecordComments from '@/components/record-context/RecordComments';
import { imageWithRedlines, pdfWithRedlines } from './save-drawing-redlines';

export default function DrawingReview({
  drawingId,
  revisionId,
  kind,
  bytes,
  url,
  title,
  isLatest,
  onSaved,
  recordType,
}) {
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [imageRatio, setImageRatio] = useState(null);
  const [marking, setMarking] = useState(false);
  const [strokes, setStrokes] = useState([]);
  const [undone, setUndone] = useState([]);
  const [draft, setDraft] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const active = useRef(null);
  const pan = useRef(null);
  const viewer = useRef(null);
  const dock = useRef(null);
  const canUpload = usePermission('drawings', 'create');
  const isDrawing = recordType === 'drawing';
  const capabilities = useGetDocCapabilitiesQuery(
    { type: 'drawing', id: drawingId },
    { skip: !isDrawing || !isLatest, refetchOnMountOrArgChange: true },
  );
  const shared = useGetDrawingRedlinesQuery(
    { id: drawingId, revisionId },
    { skip: !isDrawing, refetchOnMountOrArgChange: true, pollingInterval: 30000, skipPollingIfUnfocused: true },
  );
  const [saveShared] = useSaveDrawingRedlinesMutation();
  const reviewer = capabilities.currentData?.canReview === true;
  const [addRevision] = useAddDrawingRevisionMutation();
  const canSave = isDrawing && isLatest && !capabilities.isFetching &&
    !capabilities.isError && (reviewer || canUpload);
  const sideways = rotation === 90 || rotation === 270;

  useEffect(() => {
    const stage = viewer.current;
    const toolbar = dock.current;
    const observer = new ResizeObserver(() => {
      stage.style.setProperty('--ds-review-dock-height', `${toolbar.offsetHeight + 8}px`);
    });
    observer.observe(toolbar);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKeyDown(event) {
      if (event.key === 'Escape' && !event.defaultPrevented) setExpanded(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [expanded]);

  async function saveRedlines() {
    if (saving || !canSave || !strokes.length) return;
    setSaving(true);
    try {
      if (reviewer) {
        await saveShared({
          id: drawingId,
          revisionId,
          strokes: strokes.map(({ page, points }) => ({ page, points })),
        }).unwrap();
        setStrokes([]);
        setUndone([]);
        setMarking(false);
        toast.success('Redlines shared with everyone who can view this revision.');
        return;
      }
      const render = kind === 'pdf' ? pdfWithRedlines : imageWithRedlines;
      const file = await render(bytes, strokes, title || 'Drawing');
      if (file.size > MAX_UPLOAD_BYTES) {
        toast.warning(
          `The marked-up drawing exceeds ${MAX_UPLOAD_MB} MB. Your redlines are still in the draft.`,
        );
        return;
      }
      const revision = await addRevision({
        id: drawingId,
        data: { baseRevisionId: revisionId },
        file,
      }).unwrap();
      toast.success('Redlines saved. Use review in the status bar to give an approval decision.');
      onSaved(revision.id);
    } catch (failure) {
      toast.error(
        `${requestErrorMessage(failure, 'Could not save redlines.', { upload: true })} Your draft is still here.`,
      );
    } finally {
      setSaving(false);
    }
  }

  function fit() {
    setZoom(1);
    viewer.current
      .querySelector('.pdf-preview, .ds-review-image-scroll')
      ?.scrollTo({ top: 0, left: 0 });
  }

  function point(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width));
    const y = Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height));
    // Store strokes in the original preview coordinates for export.
    const [u, v] = {
      0: [x, y],
      90: [y, 1 - x],
      180: [1 - x, 1 - y],
      270: [1 - y, x],
    }[rotation];
    return `${Math.round(u * 1000)},${Math.round(v * 1000)}`;
  }

  function overlay(page) {
    return (
      <svg
        className={`ds-review-overlay${marking ? ' ds-review-overlay--active' : ''}`}
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        aria-hidden="true"
        onPointerDown={(event) => {
          if (!marking || saving || active.current || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          const start = point(event);
          active.current = {
            page,
            pointer: event.pointerId,
            points: `${start} ${start}`,
            last: start,
          };
          setDraft(active.current);
        }}
        onPointerMove={(event) => {
          if (active.current?.pointer !== event.pointerId) return;
          const next = point(event);
          if (next === active.current.last) return;
          const points =
            active.current.points.length > 12000
              ? active.current.points
                  .split(' ')
                  .filter((_point, index) => index % 2 === 0)
                  .join(' ')
              : active.current.points;
          active.current = { ...active.current, points: `${points} ${next}`, last: next };
          setDraft(active.current);
        }}
        onPointerUp={(event) => {
          if (active.current?.pointer !== event.pointerId) return;
          const stroke = { ...active.current, points: `${active.current.points} ${point(event)}` };
          setStrokes((previous) => [...previous, stroke]);
          setUndone([]);
          active.current = null;
          setDraft(null);
        }}
        onLostPointerCapture={(event) => {
          if (active.current?.pointer !== event.pointerId) return;
          active.current = null;
          setDraft(null);
        }}
      >
        <g transform={`rotate(${rotation} 500 500)`}>
          {shared.currentData?.map((stroke, index) =>
            stroke.page === page ? <polyline key={`shared-${index}`} points={stroke.points} /> : null,
          )}
          {strokes
            .filter((stroke) => stroke.page === page)
            .map((stroke, index) => (
              <polyline key={index} points={stroke.points} />
            ))}
          {draft?.page === page && <polyline points={draft.points} />}
        </g>
      </svg>
    );
  }

  return (
    <div
      ref={viewer}
      className={`ds-review ds-review--interactive${expanded ? ' ds-review--expanded' : ''}`}
    >
      <div
        className={`ds-review-stage${marking ? '' : ' ds-review-stage--pan'}`}
        onPointerDown={(event) => {
          if (marking || event.pointerType !== 'mouse' || event.button !== 0) return;
          const region = event.target.closest('.pdf-preview, .ds-review-image-scroll');
          if (!region || event.target === region) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          pan.current = {
            region,
            x: event.clientX,
            y: event.clientY,
            left: region.scrollLeft,
            top: region.scrollTop,
          };
        }}
        onPointerMove={(event) => {
          if (!pan.current) return;
          const { region, x, y, left, top } = pan.current;
          region.scrollTo(left + x - event.clientX, top + y - event.clientY);
        }}
        onLostPointerCapture={() => {
          pan.current = null;
        }}
      >
        {kind === 'pdf' ? (
          <PdfPreview
            bytes={bytes}
            title={title}
            zoom={zoom}
            rotation={rotation}
            renderOverlay={overlay}
          />
        ) : (
          <div
            className="ds-review-image-scroll"
            role="region"
            aria-label={title || 'Drawing Image'}
            tabIndex={0}
          >
            <div
              className={`ds-review-sheet${sideways ? ' ds-review-sheet--sideways' : ''}`}
              style={{
                width: `${zoom * 100}%`,
                aspectRatio: sideways ? 1 / imageRatio : undefined,
              }}
            >
              <img
                src={url}
                alt={title}
                draggable={false}
                onLoad={({ currentTarget }) =>
                  setImageRatio(currentTarget.naturalWidth / currentTarget.naturalHeight)
                }
                style={{
                  width: sideways ? `${imageRatio * 100}%` : undefined,
                  transform: sideways
                    ? `translate(-50%, -50%) rotate(${rotation}deg)`
                    : `rotate(${rotation}deg)`,
                }}
              />
              {overlay(1)}
            </div>
          </div>
        )}
      </div>
      <div ref={dock} className="ds-review-dock">
        <div className="ds-review-tools" role="group" aria-label="Drawing Review Tools">
          {reviewer && strokes.length > 0 && <span role="status">Unshared Redlines · Share Before Reviewing</span>}
          {shared.isError ? (
            <button type="button" onClick={shared.refetch}>Redlines Unavailable · Retry</button>
          ) : shared.currentData?.length > 0 && (
            <span role="status">Shared Redlines ({shared.currentData.length})</span>
          )}
          <Button
            size="sm"
            variant="ghost"
            icon={ZoomOut}
            title="Zoom Out"
            aria-label="Zoom Out"
            disabled={zoom <= 0.5}
            onClick={() => setZoom((value) => value - 0.25)}
          />
          <output aria-label="Zoom Level">{zoom * 100}%</output>
          <Button
            size="sm"
            variant="ghost"
            icon={ZoomIn}
            title="Zoom in"
            aria-label="Zoom in"
            disabled={zoom >= 4}
            onClick={() => setZoom((value) => value + 0.25)}
          />
          <Button
            size="sm"
            variant="ghost"
            icon={Scan}
            title="Fit Width"
            aria-label="Fit Width"
            onClick={fit}
          />
          <Button
            size="sm"
            variant="ghost"
            icon={RotateCw}
            title="Rotate Clockwise"
            aria-label="Rotate 90 Degrees Clockwise"
            disabled={!!draft || (kind === 'image' && !imageRatio)}
            onClick={() => setRotation((angle) => (angle + 90) % 360)}
          />
          <Button
            size="sm"
            variant="ghost"
            icon={expanded ? Minimize : Maximize}
            title={expanded ? 'Exit Expanded View' : 'Expand Viewer'}
            aria-label={expanded ? 'Exit Expanded View' : 'Expand Viewer'}
            aria-pressed={expanded}
            onClick={() => setExpanded(!expanded)}
          />
          <Button
            size="sm"
            variant={!marking ? 'soft' : 'ghost'}
            icon={Hand}
            title="Pan and Scroll"
            aria-label="Pan and Scroll"
            aria-pressed={!marking}
            onClick={() => setMarking(false)}
          />
          <Button
            size="sm"
            variant={marking ? 'primary' : 'ghost'}
            icon={Pencil}
            title="Redline"
            aria-label="Redline"
            aria-pressed={marking}
            onClick={() => setMarking(true)}
          />
          <RecordComments type={recordType} id={drawingId} />
          <Button
            size="sm"
            variant="ghost"
            icon={Undo2}
            title="Undo Redline"
            aria-label="Undo Redline"
            disabled={saving || !strokes.length}
            onClick={() => {
              setUndone([...undone, strokes.at(-1)]);
              setStrokes(strokes.slice(0, -1));
            }}
          />
          <Button
            size="sm"
            variant="ghost"
            icon={Redo2}
            title="Redo Redline"
            aria-label="Redo Redline"
            disabled={saving || !undone.length}
            onClick={() => {
              setStrokes([...strokes, undone.at(-1)]);
              setUndone(undone.slice(0, -1));
            }}
          />
          {canSave && (
            <Button
              size="sm"
              variant="primary"
              disabled={saving || !strokes.length || !!draft}
              onClick={saveRedlines}
            >
              {saving ? 'Saving…' : reviewer ? 'Share redlines' : 'Save as revision'}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
