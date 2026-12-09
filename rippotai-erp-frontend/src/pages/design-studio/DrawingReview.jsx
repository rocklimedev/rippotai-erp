import { useEffect, useRef, useState } from 'react';
import { Hand, Maximize, Minimize, Pencil, Redo2, Scan, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import { useAddDrawingRevisionMutation } from '@/api/documents/drawing.api';
import { Button } from '@/components/inos';
import PdfPreview from '@/components/print-document/PdfPreview';
import { usePermission } from '@/hooks/use-permission';
import { toast } from 'sonner';
import RecordComments from '@/components/record-context/RecordComments';
import { imageWithRedlines, pdfWithRedlines } from './save-drawing-redlines';

export default function DrawingReview({ drawingId, revisionId, kind, bytes, url, title, isLatest, onSaved, recordType }) {
  const [zoom, setZoom] = useState(1);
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
  const [addRevision] = useAddDrawingRevisionMutation();
  const canSave = canUpload && isLatest;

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
      const render = kind === 'pdf' ? pdfWithRedlines : imageWithRedlines;
      const file = await render(bytes, strokes, title || 'Drawing');
      const revision = await addRevision({ id: drawingId, data: { baseRevisionId: revisionId }, file }).unwrap();
      toast.success('Redlines saved. Use Review in the status bar to give an approval decision.');
      onSaved(revision.id);
    } catch (failure) {
      toast.error(failure?.data?.message || failure?.message || 'Could not save redlines. Your draft is still here.');
    } finally {
      setSaving(false);
    }
  }

  function fit() {
    setZoom(1);
    viewer.current.querySelector('.pdf-preview, .ds-review-image-scroll')?.scrollTo({ top: 0, left: 0 });
  }

  function point(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width));
    const y = Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height));
    return `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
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
          active.current = { page, pointer: event.pointerId, points: `${start} ${start}`, last: start };
          setDraft(active.current);
        }}
        onPointerMove={(event) => {
          if (active.current?.pointer !== event.pointerId) return;
          const next = point(event);
          if (next === active.current.last) return;
          const points = active.current.points.length > 12000
            ? active.current.points.split(' ').filter((_point, index) => index % 2 === 0).join(' ')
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
        {strokes.filter((stroke) => stroke.page === page).map((stroke, index) => (
          <polyline key={index} points={stroke.points} />
        ))}
        {draft?.page === page && <polyline points={draft.points} />}
      </svg>
    );
  }

  return (
    <div ref={viewer} className={`ds-review ds-review--interactive${expanded ? ' ds-review--expanded' : ''}`}>
      <div
        className={`ds-review-stage${marking ? '' : ' ds-review-stage--pan'}`}
        onPointerDown={(event) => {
          if (marking || event.pointerType !== 'mouse' || event.button !== 0) return;
          const region = event.target.closest('.pdf-preview, .ds-review-image-scroll');
          if (!region || event.target === region) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          pan.current = { region, x: event.clientX, y: event.clientY, left: region.scrollLeft, top: region.scrollTop };
        }}
        onPointerMove={(event) => {
          if (!pan.current) return;
          const { region, x, y, left, top } = pan.current;
          region.scrollTo(left + x - event.clientX, top + y - event.clientY);
        }}
        onLostPointerCapture={() => { pan.current = null; }}
      >
        {kind === 'pdf' ? (
          <PdfPreview bytes={bytes} title={title} zoom={zoom} renderOverlay={overlay} />
        ) : (
          <div className="ds-review-image-scroll" role="region" aria-label={title || 'Drawing image'} tabIndex={0}>
            <div className="ds-review-sheet" style={{ width: `${zoom * 100}%` }}>
              <img src={url} alt={title} draggable={false} />
              {overlay(1)}
            </div>
          </div>
        )}
      </div>
      <div ref={dock} className="ds-review-dock">
        <div className="ds-review-tools" role="group" aria-label="Drawing review tools">
          <Button size="sm" variant="ghost" icon={ZoomOut} title="Zoom out" aria-label="Zoom out" disabled={zoom <= 0.5} onClick={() => setZoom((value) => value - 0.25)} />
          <output aria-label="Zoom level">{zoom * 100}%</output>
          <Button size="sm" variant="ghost" icon={ZoomIn} title="Zoom in" aria-label="Zoom in" disabled={zoom >= 4} onClick={() => setZoom((value) => value + 0.25)} />
          <Button size="sm" variant="ghost" icon={Scan} title="Fit width" aria-label="Fit width" onClick={fit} />
          <Button size="sm" variant="ghost" icon={expanded ? Minimize : Maximize} title={expanded ? 'Exit expanded view' : 'Expand viewer'} aria-label={expanded ? 'Exit expanded view' : 'Expand viewer'} aria-pressed={expanded} onClick={() => setExpanded(!expanded)} />
          <Button size="sm" variant={!marking ? 'soft' : 'ghost'} icon={Hand} title="Pan and scroll" aria-label="Pan and scroll" aria-pressed={!marking} onClick={() => setMarking(false)} />
          <Button size="sm" variant={marking ? 'primary' : 'ghost'} icon={Pencil} title="Redline" aria-label="Redline" aria-pressed={marking} onClick={() => setMarking(true)} />
          <RecordComments type={recordType} id={drawingId} />
          <Button size="sm" variant="ghost" icon={Undo2} title="Undo redline" aria-label="Undo redline" disabled={saving || !strokes.length} onClick={() => { setUndone([...undone, strokes.at(-1)]); setStrokes(strokes.slice(0, -1)); }} />
          <Button size="sm" variant="ghost" icon={Redo2} title="Redo redline" aria-label="Redo redline" disabled={saving || !undone.length} onClick={() => { setStrokes([...strokes, undone.at(-1)]); setUndone(undone.slice(0, -1)); }} />
          {canSave && <Button size="sm" variant="primary" disabled={saving || !strokes.length || !!draft} onClick={saveRedlines}>{saving ? 'Saving…' : 'Save redlines'}</Button>}
        </div>
      </div>
    </div>
  );
}
