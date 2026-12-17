import { formatRevision } from '@/lib/format-revision';
// Design Studio → Upload drawings.
// Full-width batch uploader: drop zone + queue (left), details for the selected file(s) (right),
// recent drawings of the chosen project underneath the queue so the page never sits empty.
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  CheckCircle2,
  CloudUpload,
  FolderOpen,
  LayoutGrid,
  Plug,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';

import {
  Page,
  PageHeader,
  Card,
  Button,
  Pill,
  EmptyState,
  Field,
  TextInput,
  SelectInput,
  TextArea,
  FormActions,
} from '@/components/inos';
import { useAuth } from '@/context/AuthContext';
import {
  drawingApi,
  useGetDrawingsQuery,
  useGetDrawingByIdQuery,
  useAddDrawingRevisionMutation,
  useCreateDrawingMutation,
} from '@/api/documents/drawing.api';
import { useGetProjectsQuery } from '@/api/projects/project.api';
import { useGetUsersQuery } from '@/api/users/user.api';
import { useGetDocumentTypesQuery } from '@/api/documents/document.api';
import UploadTypePicker from '@/components/projects/upload-docs/UploadTypePicker';
import DrawingRoomPicker from '@/components/projects/upload-docs/DrawingRoomPicker';
import DrawingAreaPicker from '@/components/projects/upload-docs/DrawingAreaPicker';

import { FileThumb, ProjectPicker } from './DrawingBits';
import {
  ACCEPT,
  ACCEPT_EXT,
  PHASES,
  STATUSES,
  extOf,
  fileKind,
  formatBytes,
  formatDate,
  latestRevision,
  maxSequence,
  nextRevisionLabel,
  projectCode,
  pad3,
  phaseLabel,
  statusTone,
  titleFromFilename,
  updatedAt,
} from './drawingUtils';
import './drawings.css';
import {
  MAX_UPLOAD_MB,
  MAX_UPLOAD_BYTES,
  requestErrorMessage,
  uploadSizeWarning,
} from '@/lib/upload-feedback';

const MIXED = Symbol('mixed');
const today = () => new Date().toISOString().slice(0, 10);
let keySeq = 0;

export default function DrawingUploadPage({
  embedded = false,
  target,
  onCancel,
  onUploaded,
  onBusyChange,
} = {}) {
  const nav = useNavigate();
  const dispatch = useDispatch();
  const [params] = useSearchParams();
  const { id: routeDrawingId } = useParams();
  const { user } = useAuth();
  const location = useLocation();
  const queuedDocket = useRef(null);

  const presetDrawingId = target ? '' : routeDrawingId || params.get('drawing') || '';
  const { currentData: presetDrawing, isError: presetError } = useGetDrawingByIdQuery(
    presetDrawingId,
    {
      skip: !presetDrawingId,
    },
  );
  const [selectedProjectId, setProjectId] = useState(
    target?.projectId || params.get('project') || '',
  );
  const projectId = presetDrawingId ? presetDrawing?.projectId || '' : selectedProjectId;
  const [floorId, setFloorId] = useState(() => (target ? '' : params.get('floor') || ''));
  const [defaults, setDefaults] = useState(() => ({
    title: target?.name || '',
    documentTypeId: target?.documentTypeId || params.get('documentTypeId') || '',
    phaseCode: target?.phaseCode || params.get('phase') || '05_DESIGN',
    revision: '',
    issueDate: today(),
    sheetNumber: '',
    drawnBy: user?.id,
    checkedBy: '',
    remarks: '',
  }));
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState([]);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [creatingCategory, setCreatingCategory] = useState(false);
  useEffect(() => {
    onBusyChange?.(busy || creatingCategory);
  }, [busy, creatingCategory, onBusyChange]);
  const [triedSubmit, setTriedSubmit] = useState(false);
  const inputRef = useRef(null);

  const {
    data: projects = [],
    isError: projectsError,
    refetch: retryProjects,
  } = useGetProjectsQuery({});
  const { data: users = [] } = useGetUsersQuery({});
  const {
    data: typesResponse = [],
    isError: typesError,
    refetch: retryTypes,
  } = useGetDocumentTypesQuery({ isActive: true });
  const drawingTypes = (
    Array.isArray(typesResponse) ? typesResponse : typesResponse.items || typesResponse.data || []
  ).filter((type) => type.targetType === 'DRAWING');
  const { data: projectDrawings = [], isFetching: drawingsLoading } = useGetDrawingsQuery(
    projectId ? { projectId } : {},
  );
  const [createDrawing] = useCreateDrawingMutation();
  const [addDrawingRevision] = useAddDrawingRevisionMutation();

  const project =
    projects.find((p) => p.id === projectId) ||
    (target ? { id: projectId, name: target.projectName } : null);
  const userList = Array.isArray(users) ? users : users?.data || [];

  // revoke previews on unmount
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(
    () => () => itemsRef.current.forEach((i) => i.previewUrl && URL.revokeObjectURL(i.previewUrl)),
    [],
  );

  /* ------------------------------------------------ numbering + matching */

  const existingByNumber = useMemo(() => {
    const m = new Map();
    if (!projectId) return m;
    projectDrawings.forEach(
      (d) => d.projectId === projectId && m.set(String(d.drawingNumber).toUpperCase(), d),
    );
    if (presetDrawing && !m.has(presetDrawing.drawingNumber.toUpperCase()))
      m.set(presetDrawing.drawingNumber.toUpperCase(), presetDrawing);
    return m;
  }, [projectDrawings, projectId, presetDrawing]);

  // Project code: reuse the prefix the project's register already uses (e.g. KAP), else initials of the name.
  const projCode = useMemo(() => {
    const tally = {};
    for (const n of existingByNumber.keys()) {
      const seg = String(n).split('-')[0];
      if (seg && seg.length <= 5) tally[seg] = (tally[seg] || 0) + 1;
    }
    const best = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
    return best ? best[0] : projectCode(project?.name);
  }, [existingByNumber, project?.name]);

  // Effective drawing numbers: manual numbers as typed, auto numbers continue each project+discipline series.
  const numbers = useMemo(() => {
    const out = {};
    const used = [
      ...existingByNumber.keys(),
      ...items.filter((i) => !i.autoNumber).map((i) => i.drawingNumber),
    ];
    const counters = {};
    for (const it of items) {
      if (!it.autoNumber) {
        out[it.key] = it.drawingNumber;
        continue;
      }
      if (!projectId) {
        out[it.key] = '';
        continue;
      }
      const prefix = `${projCode}-`;
      if (counters[prefix] == null) counters[prefix] = maxSequence(used, prefix);
      counters[prefix] += 1;
      out[it.key] = `${prefix}${pad3(counters[prefix])}`;
    }
    return out;
  }, [items, existingByNumber, projectId, projCode]);

  const nextNumberPreview = useMemo(() => {
    if (!projectId) return '';
    const prefix = `${projCode}-`;
    const used = [...existingByNumber.keys(), ...Object.values(numbers)];
    return `${prefix}${pad3(maxSequence(used, prefix) + 1)}`;
  }, [projectId, projCode, existingByNumber, numbers]);

  const issues = useMemo(() => {
    const res = {};
    const counts = {};
    items.forEach((i) => {
      if (i.state === 'done') return;
      const n = String(numbers[i.key] || '').toUpperCase();
      if (n) counts[n] = (counts[n] || 0) + 1;
    });
    items.forEach((i) => {
      if (i.state === 'done') return;
      const n = String(numbers[i.key] || '').toUpperCase();
      const e = {};
      if (!i.title.trim()) e.title = 'Name is required';
      if (!n)
        e.number = projectId
          ? 'Drawing number is required'
          : 'Pick a project to number this drawing';
      else if (counts[n] > 1) e.number = 'Same number used twice in this batch';
      res[i.key] = e;
    });
    return res;
  }, [items, numbers, projectId]);

  /* ------------------------------------------------ queue ops */

  const patch = useCallback(
    (key, p) => setItems((list) => list.map((i) => (i.key === key ? { ...i, ...p } : i))),
    [],
  );

  const addFiles = useCallback(
    (fileList) => {
      if (presetDrawingId && !presetDrawing) {
        toast.error(presetError ? 'Could not load this drawing' : 'Wait for the drawing to load');
        return;
      }
      if (presetDrawing && itemsRef.current.some((item) => item.state !== 'done')) {
        toast.error('Finish or remove the pending revision before adding another file');
        return;
      }
      const files = Array.from(fileList || []);
      const skipped = [];
      const oversized = [];
      const fresh = [];
      files.forEach((file) => {
        if (file.size > MAX_UPLOAD_BYTES) return oversized.push(file);
        if (presetDrawing && fresh.length)
          return skipped.push(`${file.name} (one revision at a time)`);
        if (!ACCEPT_EXT.includes(extOf(file.name)))
          return skipped.push(`${file.name} (unsupported file type)`);
        const kind = fileKind({ name: file.name, mime: file.type });
        fresh.push({
          key: `f${++keySeq}`,
          file,
          kind,
          previewUrl: kind === 'image' ? URL.createObjectURL(file) : null,
          ...defaults,
          drawnBy: defaults.drawnBy ?? user?.id,
          phaseCode: presetDrawing?.phaseCode || defaults.phaseCode,
          sheetNumber: presetDrawing?.sheetNumber || defaults.sheetNumber,
          title: presetDrawing?.title || defaults.title || titleFromFilename(file.name),
          drawingNumber: presetDrawing?.drawingNumber || '',
          autoNumber: !presetDrawing,
          state: 'ready',
          error: null,
          drawingId: presetDrawing?.id || null,
        });
      });
      if (oversized.length)
        toast.warning(
          oversized.length === 1
            ? uploadSizeWarning(oversized[0])
            : `${oversized.length} files exceed the ${MAX_UPLOAD_MB} MB limit and were skipped. Choose smaller files.`,
        );
      if (skipped.length)
        toast.error(
          `Skipped ${skipped.length} file${skipped.length > 1 ? 's' : ''}: ${skipped.join(', ')}`,
        );
      if (!fresh.length) return;
      setItems((list) => [...list, ...fresh]);
      setSelected(fresh.map((f) => f.key));
    },
    [defaults, presetDrawing, presetDrawingId, presetError, user?.id],
  );

  useEffect(() => {
    const file = location.state?.docketFile;
    if (
      !(file instanceof File) ||
      file.type !== 'application/pdf' ||
      queuedDocket.current === location.key
    )
      return;
    if (presetDrawingId && !presetDrawing && !presetError) return;

    queuedDocket.current = location.key;
    addFiles([file]);
    nav({ pathname: location.pathname, search: location.search }, { replace: true, state: null });
  }, [addFiles, location, nav, presetDrawing, presetDrawingId, presetError]);

  const removeItem = (key) => {
    setItems((list) => {
      const it = list.find((i) => i.key === key);
      if (it?.previewUrl) URL.revokeObjectURL(it.previewUrl);
      return list.filter((i) => i.key !== key);
    });
    setSelected((s) => s.filter((k) => k !== key));
  };

  const clearDone = () => {
    items.filter((i) => i.state === 'done').forEach((i) => removeItem(i.key));
  };

  const toggleSelect = (key, additive) => {
    setSelected((s) => {
      if (!additive) return s.length === 1 && s[0] === key ? [] : [key];
      return s.includes(key) ? s.filter((k) => k !== key) : [...s, key];
    });
  };

  const editable = items.filter((i) => selected.includes(i.key) && i.state !== 'done');
  const pending = items.filter((i) => i.state !== 'done');
  const allSelected = pending.length > 0 && pending.every((i) => selected.includes(i.key));

  /* ------------------------------------------------ field binding (defaults or selection) */

  const valueOf = (field) => {
    if (!editable.length) return defaults[field] ?? '';
    const vals = [...new Set(editable.map((i) => i[field] ?? ''))];
    return vals.length === 1 ? vals[0] : MIXED;
  };
  const setField = (field, v) => {
    setDefaults((d) => ({ ...d, [field]: v }));
    if (!editable.length) return;
    const keys = new Set(editable.map((i) => i.key));
    setItems((list) => list.map((i) => (keys.has(i.key) ? { ...i, [field]: v } : i)));
  };
  const bindText = (field) => {
    const v = valueOf(field);
    return {
      value: v === MIXED ? '' : v,
      placeholder: v === MIXED ? 'Mixed values — type to set for all' : undefined,
      onChange: (e) => setField(field, e.target.value),
    };
  };

  const single = editable.length === 1 ? editable[0] : null;
  const singleExisting = single
    ? existingByNumber.get(String(numbers[single.key] || '').toUpperCase())
    : null;
  const selectedRoom = valueOf('roomName');
  const includesRevision = editable.some(
    (item) => item.drawingId || existingByNumber.has(String(numbers[item.key] || '').toUpperCase()),
  );

  const changeProject = (id) => {
    if (id === projectId) return;
    setProjectId(id);
    setFloorId('');
    setDefaults((current) => ({ ...current, roomName: '' }));
    setItems((current) => current.map((item) => ({ ...item, roomName: '' })));
  };

  /* ------------------------------------------------ upload */

  const ready = items.filter((i) => i.state === 'ready' || i.state === 'error');
  const invalidCount = ready.filter((i) => Object.keys(issues[i.key] || {}).length).length;
  const doneCount = items.filter((i) => i.state === 'done').length;

  const clean = (o) =>
    Object.fromEntries(
      Object.entries(o).filter(([, v]) => v !== '' && v !== null && v !== undefined),
    );

  const uploadAll = async () => {
    if (busy || creatingCategory) return;
    setTriedSubmit(true);
    if (!projectId) {
      toast.error('Choose the project these drawings belong to');
      return;
    }
    if (!ready.length) return;
    if (invalidCount) {
      toast.error(
        `${invalidCount} file${invalidCount > 1 ? 's need' : ' needs'} a name or drawing number`,
      );
      setSelected(ready.filter((i) => Object.keys(issues[i.key] || {}).length).map((i) => i.key));
      return;
    }

    // freeze numbers so later refetches can't shift them mid-batch
    const snapshot = ready.map((i) => ({ ...i, drawingNumber: numbers[i.key], autoNumber: false }));
    setItems((list) =>
      list.map((i) => {
        const s = snapshot.find((x) => x.key === i.key);
        return s ? { ...i, drawingNumber: s.drawingNumber, autoNumber: false } : i;
      }),
    );

    setBusy(true);
    let ok = 0;
    for (const it of snapshot) {
      patch(it.key, { state: 'uploading', error: null });
      try {
        const existing = existingByNumber.get(String(it.drawingNumber).toUpperCase());
        if (it.documentTypeId && existing && existing.documentTypeId !== it.documentTypeId) {
          throw new Error(
            'This drawing number belongs to a different checklist item. Choose a different drawing number.',
          );
        }
        let drawingId = it.drawingId || existing?.id;
        if (!drawingId) {
          const created = await createDrawing(
            clean({
              projectId,
              floorId,
              documentTypeId: it.documentTypeId,
              title: it.title.trim(),
              roomName: it.roomName,
              drawingNumber: it.drawingNumber.trim(),
              phaseCode: it.phaseCode,
              sheetNumber: it.sheetNumber,
              remarks: it.remarks,
              drawnBy: it.drawnBy,
              checkedBy: it.checkedBy,
            }),
          ).unwrap();
          drawingId = created.id;
          patch(it.key, { drawingId });
        }
        await addDrawingRevision({
          id: drawingId,
          file: it.file,
          data: clean({
            revision: it.revision?.trim(),
            issueDate: it.issueDate,
            remarks: it.remarks,
            uploadedBy: user?.id,
            uploadedByName: user?.name,
          }),
        }).unwrap();
        patch(it.key, { state: 'done', drawingId });
        ok += 1;
      } catch (e) {
        patch(it.key, {
          state: 'error',
          error: requestErrorMessage(e, 'Could not upload this drawing. Retry from the queue.', {
            upload: true,
          }),
        });
      }
    }
    setBusy(false);
    setSelected([]);
    setTriedSubmit(false);
    dispatch(
      drawingApi.util.invalidateTags([
        'Drawing',
        'DrawingRevision',
        'DocumentRequirement',
        'ProjectDocumentPhase',
        'DocumentDashboard',
        'CommandCenterKpis',
        'CommandCenterPortfolio',
        'CommandCenterProjectPhases',
        'CommandCenterActions',
        'CommandCenterDocuments',
        'CommandCenterTasks',
        'CommandCenterCommercial',
        'CommandCenterTeamWorkload',
        'CommandCenterActivity',
        'CommandCenterGates',
      ]),
    );
    const failed = snapshot.length - ok;
    if (ok)
      toast.success(
        `${ok} drawing${ok > 1 ? 's' : ''} uploaded to ${project?.name || 'the project'}`,
      );
    if (failed) toast.error(`${failed} upload${failed > 1 ? 's' : ''} failed — see the queue`);
    if (ok && !failed) onUploaded?.();
  };

  /* ------------------------------------------------ recent panel data */

  const recent = useMemo(
    () =>
      [...projectDrawings]
        .sort((a, b) => new Date(updatedAt(b) || 0) - new Date(updatedAt(a) || 0))
        .slice(0, 8),
    [projectDrawings],
  );
  const statusCounts = useMemo(() => {
    const c = {};
    projectDrawings.forEach((d) => (c[d.status || 'Draft'] = (c[d.status || 'Draft'] || 0) + 1));
    return c;
  }, [projectDrawings]);
  const projectName = (id) => projects.find((p) => p.id === id)?.name || '—';

  /* ------------------------------------------------ render */

  const scopeBanner = !editable.length ? (
    <div className="ds-scope">
      <Wand2 size={16} aria-hidden />
      <span>
        <strong>Defaults for new files.</strong> Set these once — every file you add picks them up.
      </span>
    </div>
  ) : editable.length === 1 ? (
    <div className="ds-scope">
      <FileThumb
        name={single.file.name}
        mime={single.file.type}
        src={single.previewUrl}
        size="sm"
      />
      <span style={{ minWidth: 0 }}>
        Editing <strong style={{ overflowWrap: 'anywhere' }}>{single.file.name}</strong>
      </span>
    </div>
  ) : (
    <div className="ds-scope ds-scope--batch">
      <LayoutGrid size={16} aria-hidden />
      <span>
        <strong>Batch Edit · {editable.length} files.</strong> Changes apply to every selected file.
      </span>
    </div>
  );

  const Container = embedded ? Fragment : Page;
  const registerHref = projectId
    ? `/design/dock?project=${encodeURIComponent(projectId)}`
    : '/design/dock';
  const openDocket = () => {
    const uploadParams = new URLSearchParams(params);
    if (presetDrawingId) uploadParams.set('drawing', presetDrawingId);
    if (target?.documentTypeId) uploadParams.set('documentTypeId', target.documentTypeId);
    if (target?.phaseCode) uploadParams.set('phase', target.phaseCode);
    if (floorId) uploadParams.set('floor', floorId);
    const search = projectId ? `?project=${encodeURIComponent(projectId)}` : '';
    nav(
      { pathname: '/design-studio/create-docket', search },
      {
        state: { uploadSearch: uploadParams.toString(), uploadProjectId: projectId },
      },
    );
  };
  const createDocketButton = (
    <Button
      variant="secondary"
      icon={LayoutGrid}
      disabled={busy || creatingCategory}
      onClick={openDocket}
    >
      Create Docket
    </Button>
  );
  return (
    <Container>
      {!embedded && (
        <PageHeader
          crumbs={[
            { label: 'Design Studio', to: '/design-studio' },
            { label: 'Drawings', to: '/design/dock' },
            { label: 'Upload' },
          ]}
          title={
            presetDrawing ? `New revision · ${presetDrawing.drawingNumber}` : 'Upload Drawings'
          }
          subtitle="Drop in PDFs, CAD files or images, tag them once, and they land in the project's drawing register with revision history."
          actions={
            <>
              {createDocketButton}
              <Button variant="ghost" icon={Plug} onClick={() => nav('/settings/connectors')}>
                Connectors
              </Button>
              <Button variant="secondary" icon={FolderOpen} onClick={() => nav(registerHref)}>
                Drawing Register
              </Button>
            </>
          }
        />
      )}

      {embedded && createDocketButton}
      {projectsError && (
        <p role="alert">
          Could not load projects.{' '}
          <button type="button" className="underline" onClick={retryProjects}>
            Retry
          </button>
        </p>
      )}
      {typesError && (
        <p role="alert">
          Could not load drawing categories.{' '}
          <button type="button" className="underline" onClick={retryTypes}>
            Retry
          </button>
        </p>
      )}
      <div className="ds-upload">
        {/* ============================== LEFT: drop + queue + recent */}
        <div className="ds-upload__left">
          <div
            role="button"
            tabIndex={0}
            className={`ds-drop ${items.length ? '' : 'ds-drop--tall'} ${over ? 'is-over' : ''}`}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setOver(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              addFiles(e.dataTransfer.files);
            }}
            data-testid="drawing-dropzone"
          >
            <span className="ds-drop__art">
              <CloudUpload aria-hidden />
            </span>
            <div style={{ minWidth: 0 }}>
              <p className="ds-drop__title">
                Drop drawings here or <u>browse files</u>
              </p>
              <p className="ds-drop__text">
                Add as many sheets as you like — each one becomes a drawing (or a new revision if
                its number already exists).
              </p>
              <div className="ds-drop__formats">
                {[
                  ['PDF', 'peach'],
                  ['DWG', 'info'],
                  ['DXF', 'lilac'],
                  ['GLB', 'lilac'],
                  ['JPG', 'ok'],
                  ['PNG', 'ok'],
                ].map(([f, t]) => (
                  <span
                    key={f}
                    className="ds-drop__fmt"
                    style={{ background: `var(--${t}-bg)`, color: `var(--${t}-fg)` }}
                  >
                    {f}
                  </span>
                ))}
                <span className="ds-drop__fmt" style={{ color: 'var(--text-3)' }}>
                  up to 500 MB each
                </span>
              </div>
            </div>
            <div className="ds-drop__side">
              <Button
                variant="soft"
                icon={CloudUpload}
                onClick={(e) => (e.stopPropagation(), inputRef.current?.click())}
              >
                Choose Files
              </Button>
            </div>
            <input
              ref={inputRef}
              type="file"
              multiple={!presetDrawingId}
              accept={ACCEPT}
              hidden
              data-testid="drawing-file-input"
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>

          {items.length > 0 && (
            <Card
              flush
              title={`Upload queue · ${items.length} file${items.length > 1 ? 's' : ''}`}
              subtitle="Click a file to edit its details. Tick several to edit them together."
              actions={
                <>
                  {doneCount > 0 && (
                    <Button variant="ghost" size="sm" icon={CheckCircle2} onClick={clearDone}>
                      Clear Uploaded
                    </Button>
                  )}
                  {!busy && (
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={Trash2}
                      onClick={() => {
                        items.forEach((i) => i.previewUrl && URL.revokeObjectURL(i.previewUrl));
                        setItems([]);
                        setSelected([]);
                      }}
                    >
                      Clear All
                    </Button>
                  )}
                </>
              }
            >
              <>
                <div className="ds-queue__bar">
                  <input
                    type="checkbox"
                    aria-label="Select All Pending Files"
                    checked={allSelected}
                    onChange={() => setSelected(allSelected ? [] : pending.map((i) => i.key))}
                    style={{ width: 16, height: 16, accentColor: 'var(--brand)' }}
                  />
                  <span className="grow">
                    {selected.length ? `${editable.length} selected` : 'Select All'}
                  </span>
                  <span>{formatBytes(items.reduce((s, i) => s + i.file.size, 0))} total</span>
                </div>
                <div className="ds-queue__list">
                  {items.map((it) => {
                    const num = numbers[it.key];
                    const iss = issues[it.key] || {};
                    const existing =
                      it.state !== 'done' && !it.drawingId
                        ? existingByNumber.get(String(num || '').toUpperCase())
                        : null;
                    const isSel = selected.includes(it.key);
                    return (
                      <div
                        key={it.key}
                        className={`ds-qrow ${isSel ? 'is-selected' : ''}`}
                        onClick={(e) =>
                          it.state !== 'done' &&
                          toggleSelect(it.key, e.metaKey || e.ctrlKey || e.shiftKey)
                        }
                        data-testid="queue-row"
                      >
                        <input
                          type="checkbox"
                          checked={isSel}
                          disabled={it.state === 'done'}
                          aria-label={`Select ${it.file.name}`}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleSelect(it.key, true)}
                        />
                        <FileThumb name={it.file.name} mime={it.file.type} src={it.previewUrl} />
                        <div className="ds-qrow__main">
                          <span
                            className={`ds-qrow__title ${iss.title && triedSubmit ? 'is-missing' : ''}`}
                          >
                            {it.title || 'Unnamed — Add a Name'}
                            {it.roomName && ` · ${it.roomName}`}
                          </span>
                          <span className="ds-qrow__meta">
                            <span className="ds-qrow__num">{num || 'No Number Yet'}</span>
                            <span className="ds-rev">
                              {formatRevision(it.revision || (existing ? nextRevisionLabel(existing) : 'A'))}
                            </span>
                            <span>{phaseLabel(it.phaseCode)}</span>
                            <span>{formatBytes(it.file.size)}</span>
                            {existing && <span>New Revision</span>}
                          </span>
                          {triedSubmit && (iss.number || iss.title) && it.state !== 'done' && (
                            <span className="ds-qrow__err" style={{ textAlign: 'left' }}>
                              {iss.title || iss.number}
                            </span>
                          )}
                        </div>
                        <div className="ds-qrow__state">
                          {it.state === 'uploading' ? (
                            <span style={{ fontSize: 12, color: 'var(--text-2)' }}>Uploading…</span>
                          ) : it.state === 'done' ? (
                            <button
                              type="button"
                              className="inos-pill inos-pill--ok"
                              onClick={(e) => {
                                e.stopPropagation();
                                nav(`/design-studio/${it.drawingId}`);
                              }}
                              title="Open Drawing"
                            >
                              <CheckCircle2 size={13} aria-hidden /> Uploaded · Open
                            </button>
                          ) : it.state === 'error' ? (
                            <>
                              <Pill tone="bad" size="sm">
                                Failed
                              </Pill>
                              <span className="ds-qrow__err">{it.error}</span>
                            </>
                          ) : (
                            <Pill tone="neutral" size="sm">
                              Ready
                            </Pill>
                          )}
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={X}
                          aria-label="Remove File"
                          title="Remove from Queue"
                          disabled={it.state === 'uploading'}
                          onClick={(e) => {
                            e.stopPropagation();
                            removeItem(it.key);
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </>
            </Card>
          )}

          {/* Recent drawings for the project */}
          <Card
            title={project ? `Recent in ${project.name}` : 'Recently Uploaded'}
            subtitle={
              project
                ? `${projectDrawings.length} drawing${projectDrawings.length === 1 ? '' : 's'} in this project's register`
                : 'Latest drawings across all projects — pick a project to focus'
            }
            actions={
              !projectId && (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={FolderOpen}
                  onClick={() => nav(registerHref)}
                >
                  Open Register
                </Button>
              )
            }
          >
            {Object.keys(statusCounts).length > 0 && (
              <div className="ds-summary" style={{ marginBottom: 16 }}>
                {STATUSES.filter((s) => statusCounts[s]).map((s) => (
                  <Pill key={s} tone={statusTone(s)}>
                    {s} · {statusCounts[s]}
                  </Pill>
                ))}
              </div>
            )}
            {drawingsLoading && !recent.length ? (
              <div style={{ color: 'var(--text-3)', fontSize: 13 }}>Loading drawings…</div>
            ) : !recent.length ? (
              <EmptyState
                icon={LayoutGrid}
                title={project ? 'No Drawings in This Project Yet' : 'No Drawings Uploaded Yet'}
                text="Your first uploads will appear here with their latest revision and status."
              />
            ) : (
              <div className="ds-cards ds-cards--tight">
                {recent.map((d) => {
                  const rev = latestRevision(d);
                  return (
                    <button
                      type="button"
                      key={d.id}
                      className="ds-dcard"
                      onClick={() => nav(`/design-studio/${d.id}`)}
                    >
                      <FileThumb
                        name={rev?.filename || d.drawingNumber}
                        mime={rev?.mime}
                        src={rev?.url}
                        size="lg"
                      />
                      <div className="ds-dcard__body">
                        <span className="ds-dcard__num">{d.drawingNumber}</span>
                        <span className="ds-dcard__title">{d.title}</span>
                        <span className="ds-dcard__sub">
                          {[
                            project ? d.discipline || '—' : projectName(d.projectId),
                            d.roomName,
                            formatDate(updatedAt(d)),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                        <div className="ds-dcard__foot">
                          <span className="ds-rev">{formatRevision(rev?.revision || '—')}</span>
                          <Pill tone={statusTone(d.status)} size="sm">
                            {d.status || 'Draft'}
                          </Pill>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* ============================== RIGHT: details */}
        <aside className="ds-upload__right">
          <Card
            className="ds-details"
            title="Drawing Details"
            subtitle="Applied to the selected file(s)"
          >
            {scopeBanner}

            <div className="ds-group">
              <div className="ds-group__head">
                <h3 className="ds-group__title">Project</h3>
                {projectId && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={FolderOpen}
                    disabled={busy || creatingCategory}
                    onClick={() => nav(registerHref)}
                  >
                    Open Register
                  </Button>
                )}
              </div>
              <Field
                label="Project"
                required
                error={triedSubmit && !projectId ? 'Choose a project' : null}
                hint="Applies to the whole batch"
              >
                {target || presetDrawingId ? (
                  <TextInput value={target?.projectName || project?.name || projectId} disabled />
                ) : (
                  <ProjectPicker
                    id="ds-project"
                    projects={projects}
                    value={projectId}
                    onChange={changeProject}
                    invalid={triedSubmit && !projectId}
                  />
                )}
              </Field>
              <DrawingAreaPicker
                projectId={projectId}
                value={singleExisting?.floorId ?? floorId}
                onChange={setFloorId}
                disabled={busy || includesRevision}
              />
              <DrawingRoomPicker
                projectId={projectId}
                value={
                  singleExisting
                    ? singleExisting.roomName || ''
                    : selectedRoom === MIXED
                      ? ''
                      : selectedRoom
                }
                mixed={!singleExisting && selectedRoom === MIXED}
                onChange={(name) => setField('roomName', name)}
                disabled={busy || includesRevision}
              />
              {target ? (
                <Field label="Checklist Drawing Type" required>
                  <TextInput value={target.name} disabled />
                </Field>
              ) : (
                <UploadTypePicker
                  label="Drawing Category"
                  placeholder={valueOf('documentTypeId') === MIXED ? 'Mixed' : 'No Checklist Item'}
                  types={drawingTypes}
                  value={bindText('documentTypeId').value}
                  onSelect={(id) => setField('documentTypeId', id)}
                  phaseCode={bindText('phaseCode').value}
                  targetType="DRAWING"
                  required={false}
                  disabled={busy}
                  onCreatingChange={setCreatingCategory}
                />
              )}
              <div className="ds-grid2">
                <Field label="Phase" htmlFor="ds-phase">
                  <SelectInput
                    id="ds-phase"
                    {...bindText('phaseCode')}
                    disabled={creatingCategory}
                    placeholder={valueOf('phaseCode') === MIXED ? 'Mixed' : undefined}
                  >
                    {target?.phaseCode &&
                      !PHASES.some((phase) => phase.value === target.phaseCode) && (
                        <option value={target.phaseCode}>
                          {target.phaseName || target.phaseCode}
                        </option>
                      )}
                    {PHASES.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </SelectInput>
                </Field>
                <Field label="Sheet no." optional htmlFor="ds-sheet">
                  <TextInput
                    id="ds-sheet"
                    {...bindText('sheetNumber')}
                    placeholder={valueOf('sheetNumber') === MIXED ? 'Mixed' : 'e.g. 3 of 12'}
                  />
                </Field>
              </div>
            </div>

            <div className="ds-group">
              <div className="ds-group__head">
                <h3 className="ds-group__title">Identification</h3>
                {editable.length > 1 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={Wand2}
                    onClick={() => {
                      const keys = new Set(editable.map((i) => i.key));
                      setItems((l) =>
                        l.map((i) => (keys.has(i.key) ? { ...i, autoNumber: true } : i)),
                      );
                    }}
                  >
                    Re-Number Selected
                  </Button>
                )}
              </div>
              <Field
                label="Name"
                required
                htmlFor="ds-title"
                error={triedSubmit && single ? issues[single.key]?.title : null}
              >
                <TextInput
                  id="ds-title"
                  {...bindText('title')}
                  maxLength={255}
                  placeholder={
                    valueOf('title') === MIXED
                      ? 'Mixed Names — Type to Set for Selected Files'
                      : 'e.g. Ground floor plan'
                  }
                />
              </Field>
              {single ? (
                <>
                  <Field
                    label="Drawing Number"
                    required
                    htmlFor="ds-number"
                    error={triedSubmit ? issues[single.key]?.number : null}
                    hint={
                      singleExisting
                        ? `Matches “${singleExisting.title}” — this file uploads as ${formatRevision(single.revision || nextRevisionLabel(singleExisting))}.`
                        : single.autoNumber
                          ? 'Auto-numbered from project. Type to override.'
                          : 'Custom number.'
                    }
                  >
                    <div className="ds-inline">
                      <TextInput
                        id="ds-number"
                        className="ds-mono"
                        value={numbers[single.key] || ''}
                        disabled={Boolean(presetDrawingId)}
                        placeholder={projectId ? '' : 'Pick a Project First'}
                        onChange={(e) =>
                          patch(single.key, {
                            drawingNumber: e.target.value.toUpperCase(),
                            autoNumber: false,
                          })
                        }
                      />
                      {!single.autoNumber && !presetDrawingId && (
                        <Button
                          variant="secondary"
                          icon={Wand2}
                          title="Use the Next Number in the Series"
                          onClick={() => patch(single.key, { autoNumber: true })}
                        >
                          Auto
                        </Button>
                      )}
                    </div>
                  </Field>
                </>
              ) : (
                <p className="inos-hint" style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>
                  {editable.length > 1 ? (
                    'Names come from each file name and numbers continue the series in queue order. Click a single file to edit its name or number.'
                  ) : projectId ? (
                    <>
                      Next Number in This Series:{' '}
                      <strong className="ds-mono" style={{ color: 'var(--text)' }}>
                        {nextNumberPreview}
                      </strong>
                    </>
                  ) : (
                    'Pick a project to start auto-numbering (project code · sequence).'
                  )}
                </p>
              )}
              <div className="ds-grid2">
                <Field
                  label="Revision"
                  htmlFor="ds-rev"
                  hint={
                    singleExisting
                      ? `Next is ${formatRevision(nextRevisionLabel(singleExisting))}`
                      : 'Blank = A for new drawings'
                  }
                >
                  <TextInput
                    id="ds-rev"
                    {...bindText('revision')}
                    placeholder={valueOf('revision') === MIXED ? 'Mixed' : 'Auto'}
                  />
                </Field>
                <Field label="Issue Date" htmlFor="ds-date">
                  <TextInput id="ds-date" type="date" {...bindText('issueDate')} />
                </Field>
              </div>
            </div>

            <div className="ds-group">
              <h3 className="ds-group__title">People</h3>
              <div className="ds-grid2">
                <Field label="Drawn by" htmlFor="ds-drawn">
                  <SelectInput id="ds-drawn" {...bindText('drawnBy')} placeholder="—">
                    {userList.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name || u.email}
                      </option>
                    ))}
                  </SelectInput>
                </Field>
                <Field label="Checked by" htmlFor="ds-checked">
                  <SelectInput id="ds-checked" {...bindText('checkedBy')} placeholder="—">
                    {userList.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name || u.email}
                      </option>
                    ))}
                  </SelectInput>
                </Field>
              </div>
              <Field label="Notes" optional htmlFor="ds-notes">
                <TextArea
                  id="ds-notes"
                  rows={3}
                  {...bindText('remarks')}
                  placeholder={
                    valueOf('remarks') === MIXED ? 'Mixed Values' : "What Changed, Who it's for…"
                  }
                />
              </Field>
            </div>
          </Card>
        </aside>
      </div>

      {embedded && (
        <Button variant="ghost" disabled={busy || creatingCategory} onClick={onCancel}>
          Cancel
        </Button>
      )}
      <div className="ds-actionbar">
        <FormActions
          note={
            !items.length
              ? 'Add files to start.'
              : busy
                ? 'Uploading… keep this page open.'
                : ready.length
                  ? `${ready.length} ready${project ? ` for ${project.name}` : ' — choose a project'}${invalidCount && triedSubmit ? ` · ${invalidCount} need attention` : ''}`
                  : `${doneCount} uploaded.`
          }
          extra={
            doneCount > 0 && !busy ? (
              <Button variant="secondary" icon={FolderOpen} onClick={() => nav(registerHref)}>
                View in Register
              </Button>
            ) : null
          }
          submitLabel={ready.length > 1 ? `Upload ${ready.length} drawings` : 'Upload Drawing'}
          submitting={busy}
          submitDisabled={!ready.length || busy || creatingCategory}
          onSubmit={uploadAll}
        />
      </div>
    </Container>
  );
}
