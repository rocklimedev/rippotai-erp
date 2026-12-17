import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  FileText,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, Page, PageHeader } from '@/components/inos';
import UploadDocModal from '@/components/projects/upload-docs/UploadDocModal';
import { drawingCategoryId, hasDrawingFile, sortedRevisions } from './drawingUtils';
import {
  buildPdf,
  download,
  fmtDate,
  loadProjectDrawing,
  makeRevision,
  pageImage,
  releaseRevision,
  vLabel,
} from './drawingDocketPdf';
import './drawing-docket.css';

const latest = (drawing) => drawing.revisions.at(-1);
const active = (drawing) =>
  drawing.revisions.find(({ id }) => id === drawing.activeId) || latest(drawing);
const emptyDraft = () => ({ drawings: [], pages: [], removed: new Set(), selected: new Set() });

function syncPages(draft) {
  const order = new Map(draft.drawings.map(({ id }, index) => [id, index]));
  const wanted = new Map();
  for (const drawing of draft.drawings) {
    const revision = drawing.included && active(drawing);
    if (!revision) continue;
    for (let index = 0; index < revision.pages; index++) {
      const key = [drawing.id, revision.id, index].join('|');
      if (!draft.removed.has(key)) {
        wanted.set(key, { key, drawingId: drawing.id, revision, index, rotate: 0 });
      }
    }
  }

  const pages = draft.pages.filter(({ key }) => wanted.has(key));
  const existing = new Set(pages.map(({ key }) => key));
  let maxOrder = pages.reduce((max, entry) => Math.max(max, order.get(entry.drawingId)), -1);
  for (const page of wanted.values()) {
    if (existing.has(page.key)) continue;
    const drawingOrder = order.get(page.drawingId);
    if (drawingOrder >= maxOrder) {
      pages.push(page);
      maxOrder = drawingOrder;
    } else {
      pages.splice(
        pages.findIndex((entry) => order.get(entry.drawingId) > drawingOrder),
        0,
        page,
      );
    }
  }
  return {
    ...draft,
    pages,
    selected: new Set([...draft.selected].filter((key) => wanted.has(key))),
  };
}

function swap(items, index, direction) {
  const next = [...items];
  const target = index + direction;
  if (index >= 0 && target >= 0 && target < items.length) {
    [next[index], next[target]] = [next[target], next[index]];
  }
  return next;
}

function reorderVisiblePages(pages, visibleKeys, reorder) {
  const visible = pages.filter(({ key }) => visibleKeys.has(key));
  const reordered = reorder(visible);
  let position = 0;
  return pages.map((page) => (visibleKeys.has(page.key) ? reordered[position++] : page));
}

const previewCallbacks = new WeakMap();
let previewObserver;

function ExtractedPagePreview({ entry }) {
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    let cancelled = false;
    let url;
    buildPdf([{ entry, revision: entry.revision }], false).then(
      (bytes) => {
        if (cancelled) return;
        url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
        setPreview({ url });
      },
      () => {
        if (!cancelled) setPreview({ error: true });
      },
    );
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [entry]);

  if (preview?.error) return 'Preview unavailable';
  if (!preview) return <span role="status">Loading Page preview…</span>;
  return <iframe className="docket-page-pdf" src={preview.url} title="Drawing Page PDF" />;
}

function PageImage({ entry, maxSide, defer = false, pdfFallback = false }) {
  const target = useRef(null);
  const { revision, index, rotate } = entry;
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    let cancelled = false;
    const node = target.current;
    const load = () => {
      pageImage(revision, index, maxSide)
        .then((url) => {
          if (!cancelled) setPreview({ revision, index, url });
        })
        .catch(() => {
          if (!cancelled) setPreview({ revision, index, error: true });
        });
    };
    if (defer) {
      previewObserver ??= new IntersectionObserver(
        (entries) => {
          for (const item of entries) {
            if (!item.isIntersecting) continue;
            previewObserver.unobserve(item.target);
            previewCallbacks.get(item.target)?.();
          }
        },
        { rootMargin: '160px 0px' },
      );
      previewCallbacks.set(node, load);
      previewObserver.observe(node);
    } else {
      load();
    }
    return () => {
      cancelled = true;
      if (defer) {
        previewCallbacks.delete(node);
        previewObserver.unobserve(node);
      }
    };
  }, [defer, index, revision, maxSide]);

  const shown = preview?.revision === revision && preview.index === index ? preview : null;
  if (shown?.error && pdfFallback && revision.kind === 'pdf') {
    return <ExtractedPagePreview key={`${entry.key}:${rotate}`} entry={entry} />;
  }
  return (
    <span ref={target} className="page-image">
      {shown?.error
        ? 'Preview Unavailable'
        : shown?.url && (
            <img
              src={shown.url}
              alt=""
              style={{ transform: 'rotate(' + rotate + 'deg)' }}
              onError={() => setPreview({ revision, index, error: true })}
            />
          )}
    </span>
  );
}

function Tool({ icon: Icon, label, onClick, disabled, danger }) {
  return (
    <button
      type="button"
      className={danger ? 'ghost danger' : 'ghost'}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon className="icon" aria-hidden />
    </button>
  );
}

function DocketDialog({ children, label, className, onClose, onKeyDown }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={className}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={onKeyDown}
    >
      {children}
    </dialog>
  );
}

function DrawingRow({
  drawing,
  category,
  pageCount,
  first,
  last,
  onChange,
  onMove,
  onRevision,
  onConfirm,
}) {
  const [editing, setEditing] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const revision = active(drawing);
  return (
    <li className={'drawing' + (drawing.included ? '' : ' off')}>
      <div className="drow">
        <input
          type="checkbox"
          checked={drawing.included}
          aria-label={'Include ' + drawing.name}
          onChange={(event) => onChange({ included: event.target.checked })}
        />
        <div className="dinfo">
          {editing ? (
            <form
              className="rename"
              onSubmit={(event) => {
                event.preventDefault();
                const name = new FormData(event.currentTarget).get('name').trim();
                if (name) onChange({ name });
                setEditing(false);
              }}
            >
              <input
                autoFocus
                name="name"
                defaultValue={drawing.name}
                aria-label="Drawing Name"
                maxLength={120}
                required
              />
              <button className="btn sm primary" type="submit">
                Save
              </button>
              <button className="btn sm" type="button" onClick={() => setEditing(false)}>
                Cancel
              </button>
            </form>
          ) : (
            <div className="dname">{drawing.name}</div>
          )}
          <div className="dmeta">
            {drawing.number} · {category} · {revision ? vLabel(revision) : 'No Revisions'}
            {revision && revision === latest(drawing) ? ' (latest)' : ''} · {pageCount}{' '}
            {pageCount === 1 ? 'page' : 'pages'} in docket
          </div>
        </div>
        <div className="dtools">
          <Tool icon={ChevronUp} disabled={first} label="Move Up" onClick={() => onMove(-1)} />
          <Tool icon={ChevronDown} disabled={last} label="Move Down" onClick={() => onMove(1)} />
          <Tool icon={Pencil} label="Rename Drawing" onClick={() => setEditing(true)} />
          <Tool
            icon={Trash2}
            danger
            label="Remove Drawing"
            onClick={() => onConfirm({ drawing })}
          />
        </div>
      </div>
      <div className="dfoot">
        <button
          type="button"
          className="btn sm"
          aria-expanded={versionsOpen}
          onClick={() => setVersionsOpen(!versionsOpen)}
        >
          {versionsOpen ? 'Hide' : 'Show'} revisions ({drawing.revisions.length})
        </button>
        <label className="btn sm revision-upload">
          <Upload className="icon" aria-hidden /> Upload New Revision
          <input
            type="file"
            accept=".pdf,.png,.jpg,.jpeg"
            onChange={(event) => {
              const file = event.target.files[0];
              if (file) onRevision(file);
              event.target.value = '';
            }}
          />
        </label>
      </div>
      {versionsOpen && (
        <div className="versions">
          {!drawing.revisions.length && (
            <div className="ver">
              <small>No revisions. Upload a revision to add this drawing back.</small>
            </div>
          )}
          {[...drawing.revisions].reverse().map((item) => (
            <div className={'ver' + (item === revision ? ' active' : '')} key={item.id}>
              <div className="grow">
                <strong>{vLabel(item)}</strong>{' '}
                {item === latest(drawing) && <span className="chip latest">Latest</span>}{' '}
                {item === revision && <span className="chip green">In Docket</span>}
                <small>
                  {item.name} · {fmtDate(item.date)} · {item.pages}{' '}
                  {item.pages === 1 ? 'page' : 'pages'}
                </small>
              </div>
              {item !== revision && (
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => {
                    onChange({ activeId: item.id });
                    toast.success(vLabel(item) + ' is now in the docket');
                  }}
                >
                  Use
                </button>
              )}
              <Tool
                icon={Trash2}
                danger
                label={'Delete ' + vLabel(item)}
                onClick={() => onConfirm({ drawing, revision: item })}
              />
            </div>
          ))}
        </div>
      )}
    </li>
  );
}

export default function DrawingDocketWorkspace({
  projectId,
  projects,
  onProjectChange,
  drawings,
  drawingsError,
  types,
  categoriesError,
  canUpload,
  uploadOpen,
  setUploadOpen,
  uploadConfig,
  onBack,
  onQueue,
}) {
  const [draft, setDraft] = useState(emptyDraft);
  const [category, setCategory] = useState('');
  const [withIndex, setWithIndex] = useState(true);
  const [progress, setProgress] = useState(null);
  const [pending, setPending] = useState(null);
  const [viewKey, setViewKey] = useState(null);
  const [confirmation, setConfirmation] = useState(null);
  const [drag, setDrag] = useState(null);
  const imported = useRef(new Set());
  const resources = useRef(new Map());
  const lifecycle = useRef(null);
  const exporting = useRef(false);
  const typeMap = useMemo(() => new Map(types.map((type) => [type.id, type])), [types]);

  useEffect(() => {
    const controller = new AbortController();
    const loaded = resources.current;
    const importedIds = imported.current;
    lifecycle.current = controller.signal;
    return () => {
      controller.abort();
      for (const revision of loaded.values()) releaseRevision(revision);
      loaded.clear();
      importedIds.clear();
    };
  }, []);

  useEffect(() => {
    if (!drawings) return;
    const controller = new AbortController();
    const { signal } = controller;
    const sources = drawings
      .filter((drawing) => !imported.current.has(drawing.id))
      .sort((a, b) => (a.documentType?.name || '').localeCompare(b.documentType?.name || ''))
      .map((drawing) => ({ drawing, source: sortedRevisions(drawing).find(hasDrawingFile) }))
      .filter(({ source }) => source);

    async function load() {
      let unavailable = 0;
      for (let offset = 0; offset < sources.length; offset += 3) {
        setProgress({ processed: offset, total: sources.length, importing: true });
        const results = await Promise.all(
          sources.slice(offset, offset + 3).map((source) => loadProjectDrawing(source, signal)),
        );
        const batch = results.filter(Boolean);
        if (signal.aborted) {
          for (const drawing of batch) drawing.revisions.forEach(releaseRevision);
          return;
        }
        unavailable += results.length - batch.length;
        for (const drawing of batch) {
          imported.current.add(drawing.sourceDrawing.id);
          const [revision] = drawing.revisions;
          resources.current.set(revision.id, revision);
        }
        setDraft((current) => syncPages({ ...current, drawings: [...current.drawings, ...batch] }));
      }
      if (!signal.aborted)
        setProgress({ loaded: imported.current.size, unavailable, importing: false });
    }
    void load();
    return () => controller.abort();
  }, [drawings]);

  const { pages, selected, removed } = draft;
  const drawingMap = new Map(draft.drawings.map((drawing) => [drawing.id, drawing]));
  const visiblePages = category
    ? pages.filter(
        ({ drawingId }) => drawingCategoryId(drawingMap.get(drawingId).sourceDrawing) === category,
      )
    : pages;
  const visibleKeys = new Set(visiblePages.map(({ key }) => key));
  const selectedPages = visiblePages.filter(({ key }) => selected.has(key));
  const selectedKeys = selectedPages.map(({ key }) => key);
  const pageNumbers = new Map(pages.map(({ key }, index) => [key, index + 1]));
  const visibleDrawingCount = new Set(visiblePages.map(({ drawingId }) => drawingId)).size;
  const categories = new Map(types.map(({ id, name }) => [id, name]));
  for (const drawing of drawings || []) {
    const type = typeMap.get(drawingCategoryId(drawing)) || drawing.documentType;
    if (type) categories.set(type.id, type.name);
  }
  const counts = new Map();
  for (const { drawingId } of pages) counts.set(drawingId, (counts.get(drawingId) || 0) + 1);
  const importing = Boolean(projectId && !drawingsError && (!drawings || progress?.importing));
  const canExport = pages.length > 0 && !pending && !importing;
  const viewedIndex = visiblePages.findIndex(({ key }) => key === viewKey);
  const viewed = visiblePages[viewedIndex];

  function updateDrawing(id, update) {
    setDraft((current) =>
      syncPages({
        ...current,
        drawings: current.drawings.map((drawing) =>
          drawing.id === id ? { ...drawing, ...update } : drawing,
        ),
      }),
    );
  }

  async function addRevision(drawing, file) {
    const signal = lifecycle.current;
    try {
      const revision = await makeRevision(file);
      if (signal.aborted) {
        releaseRevision(revision);
        return;
      }
      resources.current.set(revision.id, revision);
      setDraft((current) =>
        syncPages({
          ...current,
          drawings: current.drawings.map((item) =>
            item.id === drawing.id
              ? {
                  ...item,
                  included: true,
                  activeId: revision.id,
                  revisions: [
                    ...item.revisions,
                    {
                      ...revision,
                      n: Math.max(0, ...item.revisions.map(({ n }) => n)) + 1,
                    },
                  ],
                }
              : item,
          ),
        }),
      );
      toast.success(file.name + ' added to the docket');
    } catch (error) {
      if (!signal.aborted) toast.error('Could not read ' + file.name);
      console.error(error);
    }
  }

  function moveDrawing(index, direction) {
    setDraft((current) => {
      const ordered = swap(current.drawings, index, direction);
      const order = new Map(ordered.map(({ id }, position) => [id, position]));
      return {
        ...current,
        drawings: ordered,
        pages: [...current.pages].sort((a, b) => order.get(a.drawingId) - order.get(b.drawingId)),
      };
    });
  }

  function confirmRemoval() {
    const { drawing, revision } = confirmation;
    for (const item of revision ? [revision] : drawing.revisions) {
      releaseRevision(item);
      resources.current.delete(item.id);
    }
    setDraft((current) =>
      syncPages({
        ...current,
        drawings: revision
          ? current.drawings.map((item) =>
              item.id !== drawing.id
                ? item
                : {
                    ...item,
                    activeId: item.activeId === revision.id ? null : item.activeId,
                    revisions: item.revisions.filter(({ id }) => id !== revision.id),
                  },
            )
          : current.drawings.filter(({ id }) => id !== drawing.id),
      }),
    );
    setConfirmation(null);
    toast.success(revision ? vLabel(revision) + ' deleted' : 'Drawing removed');
  }

  function rotate(keys) {
    const targets = new Set(keys);
    setDraft((current) => ({
      ...current,
      pages: current.pages.map((page) =>
        targets.has(page.key) ? { ...page, rotate: (page.rotate + 90) % 360 } : page,
      ),
    }));
  }

  function removePages(keys) {
    setDraft((current) =>
      syncPages({ ...current, removed: new Set([...current.removed, ...keys]) }),
    );
    toast.success(
      keys.length + (keys.length === 1 ? ' page removed' : ' pages removed') + ' from the docket',
    );
  }

  function togglePage(key, checked) {
    setDraft((current) => {
      const next = new Set(current.selected);
      if (checked) next.add(key);
      else next.delete(key);
      return { ...current, selected: next };
    });
  }

  function dropPage(target) {
    const from = drag?.key;
    if (from && from !== target) {
      reorderPages((visible) => {
        const dragged = visible.find(({ key }) => key === from);
        const ordered = visible.filter(({ key }) => key !== from);
        const index = ordered.findIndex(({ key }) => key === target);
        if (!dragged || index === -1) return visible;
        ordered.splice(index, 0, dragged);
        return ordered;
      });
    }
    setDrag(null);
  }

  function reorderPages(reorder) {
    setDraft((current) => ({
      ...current,
      pages: reorderVisiblePages(current.pages, visibleKeys, reorder),
    }));
  }

  function selectVisiblePages(checked) {
    setDraft((current) => ({
      ...current,
      selected: checked
        ? new Set([...current.selected, ...visibleKeys])
        : new Set([...current.selected].filter((key) => !visibleKeys.has(key))),
    }));
  }

  async function exportPages(mode) {
    if (exporting.current) return;
    const extracting = mode === 'extract';
    const entries = extracting ? selectedPages : pages;
    if (!entries.length || (!extracting && importing)) return;

    const signal = lifecycle.current;
    exporting.current = true;
    setPending(mode);
    const filename = extracting ? 'Extracted drawing pages.pdf' : 'Drawing docket.pdf';
    try {
      if (!document.hidden) {
        await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
      }
      const bytes = await buildPdf(
        entries.map((entry) => {
          const drawing = drawingMap.get(entry.drawingId);
          return { entry, revision: entry.revision, label: drawing.number + '  ' + drawing.name };
        }),
        !extracting && withIndex,
      );
      if (signal.aborted) return;
      if (mode === 'queue') onQueue(new File([bytes], filename, { type: 'application/pdf' }));
      else download(bytes, filename);
      toast.success(extracting ? 'Extracted pages are ready' : 'Docket is ready');
    } catch (error) {
      if (!signal.aborted) toast.error('Could not build the PDF: ' + error.message);
    } finally {
      exporting.current = false;
      if (!signal.aborted) setPending(null);
    }
  }

  const fetchingMessage = progress?.importing
    ? 'Loading uploaded drawings (' +
      progress.processed +
      ' of ' +
      progress.total +
      ' processed). This may take a few minutes.'
    : 'Loading uploaded drawings. This may take a few minutes.';

  return (
    <>
      <Page className={uploadOpen ? 'ds-docket-page--upload-open' : undefined}>
        <PageHeader
          crumbs={[
            { label: 'Design Studio', to: '/design-studio' },
            { label: 'Drawings', to: '/design/dock' },
            { label: 'Create Docket' },
          ]}
          title="Create Docket"
          actions={
            <>
              <Button variant="ghost" onClick={onBack}>
                Back to Upload
              </Button>
              {canUpload && (
                <Button variant="primary" icon={Plus} onClick={() => setUploadOpen(true)}>
                  Add Drawings
                </Button>
              )}
              <Button icon={Download} disabled={!canExport} onClick={() => exportPages('download')}>
                {pending === 'download' || pending === 'queue'
                  ? 'Building PDF…'
                  : 'Download Docket'}
              </Button>
            </>
          }
        />
        <div className="drawing-docket">
          <div className="layout">
            <section className="card" aria-labelledby="docket-drawings-title">
              <div className="card-head">
                <div>
                  <h2 id="docket-drawings-title">Drawings</h2>
                  <p className="sub">
                    {draft.drawings.filter(({ included }) => included).length} of{' '}
                    {draft.drawings.length} included in the docket
                  </p>
                </div>
              </div>
              <div className="category-filter">
                <div className="category-tabs" role="group" aria-label="Drawing Categories">
                  <button
                    type="button"
                    aria-pressed={category === ''}
                    aria-controls="docket-page-grid"
                    onClick={() => setCategory('')}
                  >
                    All
                  </button>
                  <div className="category-options">
                    {[...categories]
                      .sort((a, b) => a[1].localeCompare(b[1]))
                      .map(([id, name]) => (
                        <button
                          type="button"
                          key={id}
                          aria-pressed={category === id}
                          aria-controls="docket-page-grid"
                          onClick={() => setCategory(id)}
                        >
                          {name}
                        </button>
                      ))}
                  </div>
                </div>
                {categoriesError && (
                  <p className="sub" role="status">
                    Could not load the category list.
                  </p>
                )}
                {projectId && (
                  <p className="sub" role="status">
                    {drawingsError
                      ? 'Could not load uploaded drawings.'
                      : importing
                        ? fetchingMessage
                        : progress &&
                          (progress.loaded
                            ? progress.loaded + ' uploaded drawings loaded'
                            : 'No uploaded drawings loaded') +
                            (progress.unavailable
                              ? '. ' + progress.unavailable + ' unavailable or unsupported.'
                              : '')}
                  </p>
                )}
              </div>
              <ul className="dlist">
                {draft.drawings.map((drawing, index) => {
                  const typeId = drawingCategoryId(drawing.sourceDrawing);
                  if (category && category !== typeId) return null;
                  return (
                    <DrawingRow
                      key={drawing.id}
                      drawing={drawing}
                      category={categories.get(typeId) || drawing.sourceDrawing.documentType?.name}
                      pageCount={counts.get(drawing.id) || 0}
                      first={index === 0}
                      last={index === draft.drawings.length - 1}
                      onChange={(update) => updateDrawing(drawing.id, update)}
                      onMove={(direction) => moveDrawing(index, direction)}
                      onRevision={(file) => addRevision(drawing, file)}
                      onConfirm={setConfirmation}
                    />
                  );
                })}
                {!importing &&
                  !draft.drawings.some(
                    (drawing) => !category || drawingCategoryId(drawing.sourceDrawing) === category,
                  ) && (
                    <li className="empty">
                      {category
                        ? 'No drawing pages loaded for this category.'
                        : projectId
                          ? 'No drawings loaded.'
                          : 'Select a project to load its drawings.'}
                    </li>
                  )}
              </ul>
            </section>

            <section className="card" aria-labelledby="docket-pages-title">
              <div className="card-head">
                <div>
                  <h2 id="docket-pages-title">Docket Pages</h2>
                  <p className="sub">
                    {visiblePages.length
                      ? visiblePages.length +
                        ' ' +
                        (visiblePages.length === 1 ? 'page' : 'pages') +
                        ' from ' +
                        visibleDrawingCount +
                        ' ' +
                        (visibleDrawingCount === 1 ? 'drawing' : 'drawings')
                      : category
                        ? 'No pages in this category'
                        : 'Nothing in the docket yet'}
                  </p>
                </div>
                <label className="docket-project">
                  Drawing Project
                  <select
                    value={projectId}
                    onChange={(event) => onProjectChange(event.target.value)}
                  >
                    <option value="">Select a project</option>
                    {projects.map(({ id, code, name }) => (
                      <option key={id} value={id}>
                        {code ? code + ' · ' + name : name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="bar">
                <label className="check">
                  <input
                    type="checkbox"
                    aria-label="Select All Visible Pages"
                    checked={
                      visiblePages.length > 0 && selectedPages.length === visiblePages.length
                    }
                    disabled={!visiblePages.length}
                    ref={(node) => {
                      if (node)
                        node.indeterminate =
                          selectedPages.length > 0 && selectedPages.length < visiblePages.length;
                    }}
                    onChange={(event) => selectVisiblePages(event.target.checked)}
                  />
                  {selectedPages.length
                    ? selectedPages.length + ' selected'
                    : 'Select Pages to Edit'}
                </label>
                <div className="group">
                  <button
                    type="button"
                    className="btn sm"
                    disabled={!selectedPages.length || Boolean(pending)}
                    onClick={() => rotate(selectedKeys)}
                  >
                    <RotateCcw className="icon" aria-hidden /> Rotate
                  </button>
                  <button
                    type="button"
                    className="btn sm danger"
                    disabled={!selectedPages.length || Boolean(pending)}
                    onClick={() => removePages(selectedKeys)}
                  >
                    <Trash2 className="icon" aria-hidden /> Remove
                  </button>
                  <button
                    type="button"
                    className="btn sm"
                    disabled={!selectedPages.length || Boolean(pending)}
                    onClick={() => exportPages('extract')}
                  >
                    <FileText className="icon" aria-hidden />{' '}
                    {pending === 'extract' ? 'Generating…' : 'Extract Selected'}
                  </button>
                  {removed.size > 0 && (
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => {
                        setDraft((current) => syncPages({ ...current, removed: new Set() }));
                        toast.success('Removed pages restored');
                      }}
                    >
                      Restore {removed.size} removed
                    </button>
                  )}
                </div>
                <div className="group">
                  <label className="index-toggle">
                    <input
                      type="checkbox"
                      checked={withIndex}
                      onChange={(event) => setWithIndex(event.target.checked)}
                    />{' '}
                    Index Page
                  </label>
                  <button
                    type="button"
                    className="btn"
                    disabled={!canExport}
                    onClick={() => exportPages('queue')}
                  >
                    Use in Upload
                  </button>
                </div>
              </div>
              {pending === 'extract' && (
                <div className="hint" role="status">
                  Generating extracted pages. This may take a few minutes.
                </div>
              )}
              <div className="pages" id="docket-page-grid">
                {!visiblePages.length && (
                  <div className="empty page-empty">
                    {category
                      ? 'No included pages match this category.'
                      : 'Include a drawing on the left to add its pages here.'}
                  </div>
                )}
                {visiblePages.map((entry, index) => (
                  <article
                    key={entry.key}
                    className={
                      'page' +
                      (selected.has(entry.key) ? ' sel' : '') +
                      (drag?.key === entry.key ? ' dragging' : '') +
                      (drag?.target === entry.key ? ' drop-target' : '')
                    }
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = 'move';
                      event.dataTransfer.setData('text/plain', entry.key);
                      setDrag({ key: entry.key });
                    }}
                    onDragOver={(event) => {
                      if (drag && drag.key !== entry.key) {
                        event.preventDefault();
                        if (drag.target !== entry.key) setDrag({ ...drag, target: entry.key });
                      }
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      dropPage(entry.key);
                    }}
                    onDragEnd={() => setDrag(null)}
                  >
                    <label className="pick">
                      <input
                        type="checkbox"
                        checked={selected.has(entry.key)}
                        aria-label={'Select Page ' + pageNumbers.get(entry.key)}
                        onChange={(event) => togglePage(entry.key, event.target.checked)}
                      />
                    </label>
                    <button
                      type="button"
                      className="thumb"
                      aria-label={'Open Page ' + pageNumbers.get(entry.key)}
                      onClick={() => setViewKey(entry.key)}
                    >
                      <PageImage entry={entry} maxSide={320} defer />
                    </button>
                    <div className="pmeta">
                      <strong>{pageNumbers.get(entry.key)}</strong> ·{' '}
                      {drawingMap.get(entry.drawingId).number} {vLabel(entry.revision)}
                      {entry.revision.pages > 1 ? ' · p' + (entry.index + 1) : ''}
                    </div>
                    <div className="pactions">
                      <Tool
                        icon={ChevronLeft}
                        disabled={index === 0}
                        label="Move Page Left"
                        onClick={() =>
                          reorderPages((visible) =>
                            swap(
                              visible,
                              visible.findIndex(({ key }) => key === entry.key),
                              -1,
                            ),
                          )
                        }
                      />
                      <Tool
                        icon={RotateCcw}
                        label="Rotate Page"
                        onClick={() => rotate([entry.key])}
                      />
                      <Tool
                        icon={Trash2}
                        danger
                        label="Remove Page"
                        onClick={() => removePages([entry.key])}
                      />
                      <Tool
                        icon={ChevronRight}
                        disabled={index === visiblePages.length - 1}
                        label="Move Page Right"
                        onClick={() =>
                          reorderPages((visible) =>
                            swap(
                              visible,
                              visible.findIndex(({ key }) => key === entry.key),
                              1,
                            ),
                          )
                        }
                      />
                    </div>
                  </article>
                ))}
              </div>
              <div className="hint">
                Drag pages to reorder. Rotate, extract, or remove pages here.
              </div>
            </section>
          </div>
          {viewed && (
            <DocketDialog
              label="Drawing Preview"
              className="viewer"
              onClose={() => setViewKey(null)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowLeft' && visiblePages[viewedIndex - 1])
                  setViewKey(visiblePages[viewedIndex - 1].key);
                if (event.key === 'ArrowRight' && visiblePages[viewedIndex + 1])
                  setViewKey(visiblePages[viewedIndex + 1].key);
              }}
            >
              <div className="vhead">
                <div>
                  <strong>
                    {drawingMap.get(viewed.drawingId).number} ·{' '}
                    {drawingMap.get(viewed.drawingId).name}
                  </strong>
                  <div className="sub">
                    {vLabel(viewed.revision)} · page {viewed.index + 1} of {viewed.revision.pages} ·
                    docket page {pageNumbers.get(viewed.key)} of {pages.length}
                  </div>
                </div>
                <Tool icon={X} label="Close Preview" onClick={() => setViewKey(null)} />
              </div>
              <div className="vbody">
                <PageImage entry={viewed} maxSide={1400} pdfFallback />
              </div>
              <div className="vfoot">
                <div className="group">
                  <button
                    type="button"
                    className="btn sm"
                    disabled={viewedIndex === 0}
                    onClick={() => setViewKey(visiblePages[viewedIndex - 1].key)}
                  >
                    <ChevronLeft className="icon" aria-hidden /> Previous
                  </button>
                  <button
                    type="button"
                    className="btn sm"
                    disabled={viewedIndex === visiblePages.length - 1}
                    onClick={() => setViewKey(visiblePages[viewedIndex + 1].key)}
                  >
                    Next <ChevronRight className="icon" aria-hidden />
                  </button>
                </div>
                <div className="group">
                  <button type="button" className="btn sm" onClick={() => rotate([viewed.key])}>
                    <RotateCcw className="icon" aria-hidden /> Rotate
                  </button>
                  <button
                    type="button"
                    className="btn sm danger"
                    onClick={() => {
                      setViewKey(
                        visiblePages[viewedIndex + 1]?.key ||
                          visiblePages[viewedIndex - 1]?.key ||
                          null,
                      );
                      removePages([viewed.key]);
                    }}
                  >
                    <Trash2 className="icon" aria-hidden /> Remove from Docket
                  </button>
                </div>
              </div>
            </DocketDialog>
          )}
          {confirmation && (
            <DocketDialog
              label={confirmation.revision ? 'Delete Revision' : 'Remove Drawing'}
              onClose={() => setConfirmation(null)}
            >
              <div className="ask">
                <h2>
                  {confirmation.revision
                    ? 'Delete ' + vLabel(confirmation.revision) + '?'
                    : 'Remove drawing?'}
                </h2>
                <p className="sub">
                  {confirmation.revision
                    ? confirmation.revision.name + ' will be removed from this drawing.'
                    : confirmation.drawing.name +
                      ' and all its revisions will be removed from this docket.'}
                </p>
                <div className="actions">
                  <button type="button" className="btn" onClick={() => setConfirmation(null)}>
                    Cancel
                  </button>
                  <button type="button" className="btn bad" onClick={confirmRemoval}>
                    {confirmation.revision ? 'Delete Revision' : 'Remove'}
                  </button>
                </div>
              </div>
            </DocketDialog>
          )}
        </div>
      </Page>
      {uploadOpen && (
        <UploadDocModal
          cfg={uploadConfig}
          types={types}
          projectId={projectId}
          onClose={(uploaded, uploadedProjectId) => {
            setUploadOpen(false);
            if (uploaded && uploadedProjectId) onProjectChange(uploadedProjectId);
          }}
        />
      )}
    </>
  );
}
