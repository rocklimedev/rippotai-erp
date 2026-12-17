import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/inos';

function drawArrow(ctx, { start, end }) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  const width = Math.max(1, Math.min(ctx.canvas.width, ctx.canvas.height) / 160);
  const head = Math.min(length * 0.48, width * 5);
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.lineWidth = Math.min(width, head / 2);
  ctx.lineCap = 'round';
  ctx.strokeStyle = ctx.fillStyle = '#ff0000';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(length - head * 0.8, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(length, 0);
  ctx.lineTo(length - head, -head / 2);
  ctx.lineTo(length - head, head / 2);
  ctx.fill();
  ctx.restore();
}

function position(event) {
  const canvas = event.currentTarget;
  const rect = canvas.getBoundingClientRect();
  const ratio = (n) => Math.max(0, Math.min(1, n));
  return {
    x: ratio((event.clientX - rect.left) / rect.width) * canvas.width,
    y: ratio((event.clientY - rect.top) / rect.height) * canvas.height,
  };
}

// Pick the nearest shaft in image coordinates, preferring the top arrow on ties.
function pickArrow(arrows, point, tolerance) {
  let match = -1;
  arrows.forEach(({ start, end }, index) => {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const x = point.x - start.x;
    const y = point.y - start.y;
    const t = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy || 1)));
    const distance = Math.hypot(x - t * dx, y - t * dy);
    if (distance <= tolerance) {
      tolerance = distance;
      match = index;
    }
  });
  return match;
}

export default function LayoutArrowEditor({ source, initialArrows = [], onSave, onClose }) {
  const dialog = useRef(null);
  const canvas = useRef(null);
  const drag = useRef(null);
  const [image, setImage] = useState(null);
  const [history, setHistory] = useState([initialArrows]);
  const arrows = history.at(-1);
  const change = (next) => setHistory((previous) => [...previous, next]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const modal = dialog.current;
    modal.showModal();
    const img = new Image();
    const local = source instanceof Blob;
    if (!local) img.crossOrigin = 'anonymous';
    img.onload = () => {
      canvas.current.width = img.naturalWidth;
      canvas.current.height = img.naturalHeight;
      setImage(img);
    };
    img.onerror = () => setError('Unable to open this layout. Upload a PNG or JPEG and try again.');
    img.src = local ? URL.createObjectURL(source) : source;
    return () => {
      modal.close();
      img.onload = img.onerror = null;
      if (local) URL.revokeObjectURL(img.src);
    };
  }, [source]);

  const paint = useCallback((preview) => {
    if (!image) return;
    const ctx = canvas.current.getContext('2d');
    ctx.clearRect(0, 0, image.width, image.height);
    ctx.drawImage(image, 0, 0);
    for (const arrow of arrows) drawArrow(ctx, arrow);
    if (preview) drawArrow(ctx, preview);
  }, [image, arrows]);

  useEffect(() => {
    paint();
  }, [paint]);

  function finish(event) {
    const current = drag.current;
    if (current?.id !== event.pointerId) return;
    drag.current = null;
    const end = position(event);
    const { start } = current;
    paint();
    if (event.type !== 'pointerup') return;
    const scale = canvas.current.width / canvas.current.getBoundingClientRect().width;
    if (Math.hypot(end.x - start.x, end.y - start.y) >= 5 * scale) {
      change([...arrows, { start, end }]);
      return;
    }
    const index = pickArrow(arrows, start, Math.max(12 * scale, Math.min(image.width, image.height) / 60));
    if (index >= 0) change(arrows.filter((_, i) => i !== index));
  }

  async function save() {
    if (drag.current || saving) return;
    setSaving(true);
    setError('');
    try {
      paint();
      const blob = await new Promise(resolve => canvas.current.toBlob(resolve, 'image/png'));
      if (!blob || !(await onSave(new File([blob], 'marked-layout.png', { type: blob.type }), arrows))) {
        throw new Error('Layout upload failed');
      }
      onClose();
    } catch {
      setError('Could not save the marked layout. Your arrows are still here. Please retry.');
      setSaving(false);
    }
  }

  return createPortal(
    <dialog ref={dialog} aria-label="Mark Room Layout" className="m-auto rounded-xl p-4 shadow-xl backdrop:bg-black/60"
      style={{ width: 'min(96vw, 1050px)', maxHeight: '96dvh' }}
      onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }}>
      <h2 className="font-semibold">Mark Room Layout</h2>
      <p className="mb-3 text-sm">Drag to draw a red arrow. Tap or click an arrow to remove it.</p>
      {!image && !error && <p>Loading layout…</p>}
      {error && <p role="alert">{error}</p>}
      <canvas ref={canvas} aria-label="Drag to Draw Red Arrows"
        style={{ display: image ? 'block' : 'none', margin: 'auto', maxWidth: '100%', maxHeight: '65dvh',
          touchAction: 'none', cursor: 'crosshair', background: 'white' }}
        onPointerDown={(event) => {
          if (!image || saving || drag.current || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { id: event.pointerId, start: position(event) };
        }}
        onPointerMove={(event) => {
          if (drag.current?.id === event.pointerId) paint({ start: drag.current.start, end: position(event) });
        }}
        onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" variant="secondary" disabled={saving || history.length === 1}
          onClick={() => setHistory(history.slice(0, -1))}>Undo</Button>
        <Button type="button" variant="ghost" disabled={saving || !image || !arrows.length}
          onClick={() => change([])}>Clear Arrows</Button>
        <Button type="button" variant="ghost" disabled={saving} onClick={onClose}>Cancel</Button>
        <Button type="button" variant="primary" disabled={saving || history.length === 1} onClick={save}>
          {saving ? 'Saving…' : 'Save Marked Layout'}
        </Button>
      </div>
    </dialog>,
    document.body,
  );
}
