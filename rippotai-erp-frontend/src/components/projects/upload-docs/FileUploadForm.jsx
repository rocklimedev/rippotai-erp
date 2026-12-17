import { formatRevision } from '@/lib/format-revision';
// ONE form to upload or edit a drawing or a design / project document file.
// Same fields everywhere — Upload, Edit and "Upload new version":
//   Project · Category (default names, or add a new name) · Name · Issued date
//   · Drawn by · Checked by · Notes · File
//
// Drawings in Tender / Working Drawings: every upload is its own drawing
// (starts at V0). A new version of a drawing is uploaded from that drawing
// (Edit / Upload new version → V1, V2…). Single-document slots (Contract,
// Pre Design layouts…) keep one record per project; a new file is its next version.
import { useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import { toast } from 'sonner';
import { CloudUpload, FileUp, Save } from 'lucide-react';
import { Button, Field, SelectInput, TextArea, TextInput } from '@/components/inos';
import { useAuth } from '@/context/AuthContext';
import {
  drawingApi,
  useAddDrawingRevisionMutation,
  useCreateDrawingMutation,
  useGetDrawingsQuery,
  useUpdateDrawingMutation,
} from '@/api/documents/drawing.api';
import {
  useAddDocumentVersionMutation,
  useCreateDocumentMutation,
  useUpdateDocumentMutation,
} from '@/api/documents/document.api';
import { useGetUsersQuery } from '@/api/users/user.api';
import {
  ACCEPT,
  ACCEPT_EXT,
  extOf,
  formatBytes,
  latestRevision,
  maxSequence,
  nextRevisionLabel,
  pad3,
  projectCode,
} from '@/pages/design-studio/drawingUtils';
import { asList, uploadVersionTerm, useFlowTypes, useProjectsList } from './uploadDocs';
import DrawingAreaPicker from './DrawingAreaPicker';
import UploadTypePicker from './UploadTypePicker';
import DrawingRoomPicker from './DrawingRoomPicker';
import { CONCEPT_DESIGN_02, designRevisionLabel } from '@/lib/design-revisions';
import { requestErrorMessage, uploadSizeWarning } from '@/lib/upload-feedback';
import './simple-drawing-upload.css';
const today = () => new Date().toISOString().slice(0, 10);
const day = (d) => (d ? String(d).slice(0, 10) : '');

const docVersionLabel = (record, versionTerm) => {
  const m = /(\d+)/.exec(String(record?.version || ''));
  return m ? `V${Number(m[1]) + 1}` : `new ${versionTerm}`;
};

export default function FileUploadForm({
  cfg,
  types: typesProp,
  rows = [],
  projectId: fixedProject,
  typeId: presetType,
  record, // edit mode: the saved drawing / document
  focusFile = false,
  onBusyChange,
  onDone,
  onCancel,
}) {
  const { user } = useAuth();
  const dispatch = useDispatch();
  const isDrawing = cfg.target === 'DRAWING';
  const versionTerm = uploadVersionTerm(cfg).toLowerCase();
  const editing = !!record;
  const savedDrawingRevision = isDrawing && editing ? latestRevision(record) : null;
  const savedIssueDate = day(savedDrawingRevision?.issueDate);
  const hasDrawingLocation =
    isDrawing &&
    (editing ||
      (!cfg.allDrawingCategories &&
        cfg.key !== 'tender-drawings' &&
        cfg.key !== 'working-drawings'));
  const hasArea = hasDrawingLocation || cfg.key === 'design';
  const { types: loadedTypes, isError: typesError, refetch: retryTypes } = useFlowTypes(cfg);
  const types = typesProp?.length ? typesProp : loadedTypes;
  const isList = Boolean(cfg.phaseCode || cfg.allDrawingCategories);
  const singleType = !isList && types.length === 1 ? types[0] : null;

  const { projects, byId, isError: projectsError, refetch: retryProjects } = useProjectsList();
  const { data: usersData = [] } = useGetUsersQuery({});
  const users = asList(usersData);

  const sections = record?.sections && typeof record.sections === 'object' ? record.sections : {};
  const [projectId, setProjectId] = useState(fixedProject || record?.projectId || '');
  const [typeId, setTypeId] = useState(record?.documentTypeId || presetType || '');
  const [category, setCategory] = useState(null);
  const [nameInput, setName] = useState(editing ? record.title || '' : null);
  const [roomName, setRoomName] = useState(record?.roomName || '');
  const [floorId, setFloorId] = useState();
  const [issueDate, setIssueDate] = useState(
    isDrawing && editing && !focusFile ? savedIssueDate : day(record?.documentDate) || today(),
  );
  const [drawnBy, setDrawnBy] = useState(
    editing ? (isDrawing ? record.drawnBy : sections.drawnBy) || '' : user?.id || '',
  );
  const [checkedBy, setCheckedBy] = useState(
    editing ? (isDrawing ? record.checkedBy : sections.checkedBy) || '' : '',
  );
  const [notes, setNotes] = useState(editing ? record.remarks || '' : '');
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [tried, setTried] = useState(false);
  const busy = uploading || creating;

  const effectiveType =
    types.find((t) => t.id === (typeId || singleType?.id)) || category || singleType || null;
  const defaultName = isDrawing ? '' : effectiveType?.name || cfg.name;
  const name = nameInput ?? defaultName;

  const { data: projectDrawingsData } = useGetDrawingsQuery(
    { projectId },
    { skip: !projectId || !isDrawing },
  );
  const projectDrawings = useMemo(
    () => asList(projectDrawingsData).filter((d) => d.projectId === projectId),
    [projectDrawingsData, projectId],
  );

  // Single-document slots: an existing record of this type becomes a new version.
  const existing = useMemo(() => {
    if (editing) return record;
    if (!projectId || !effectiveType || (isList && effectiveType.code !== CONCEPT_DESIGN_02))
      return null;
    if (isDrawing)
      return (
        projectDrawings.find(
          (d) => (d.documentTypeId || d.document_type_id) === effectiveType.id,
        ) || null
      );
    return (
      rows.find(
        (r) => r.kind === 'document' && r.projectId === projectId && r.typeId === effectiveType.id,
      )?.record || null
    );
  }, [editing, record, isList, projectId, effectiveType, isDrawing, projectDrawings, rows]);

  const [createDrawing] = useCreateDrawingMutation();
  const [addDrawingRevision] = useAddDrawingRevisionMutation();
  const [updateDrawing] = useUpdateDrawingMutation();
  const [createDocument] = useCreateDocumentMutation();
  const [updateDocument] = useUpdateDocumentMutation();
  const [addVersion] = useAddDocumentVersionMutation();

  const pickFile = (f) => {
    if (!f) return;
    const warning = uploadSizeWarning(f);
    if (warning) return toast.warning(warning);
    if (isDrawing && !ACCEPT_EXT.includes(extOf(f.name)))
      return toast.error('Use a PDF, DWG, DXF, JPG or PNG file');
    if (isDrawing && editing && !file && issueDate === savedIssueDate) setIssueDate(today());
    setFile(f);
  };

  const nextNumber = () => {
    const numbers = projectDrawings.map((d) => String(d.drawingNumber || ''));
    const tally = {};
    numbers.forEach((n) => {
      const seg = n.split('-')[0];
      if (seg && seg.length <= 5) tally[seg] = (tally[seg] || 0) + 1;
    });
    const code =
      Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0] ||
      projectCode(byId[projectId]?.name);
    return `${code}-${pad3(maxSequence(numbers, `${code}-`) + 1)}`;
  };

  const existingRow = rows.find((row) => row.id === existing?.id);
  const versionLabel = isDrawing
    ? existing
      ? formatRevision(nextRevisionLabel(existing))
      : 'Rev 0'
    : cfg.key === 'design'
      ? existing
        ? designRevisionLabel(docVersionLabel(existing, versionTerm), existingRow?.revisionOffset)
        : 'R0'
      : existing
        ? formatRevision(docVersionLabel(existing, versionTerm))
        : 'Rev 1';
  const fileRequired = !editing || (isDrawing && focusFile);
  const changeRevisionDate = Boolean(savedDrawingRevision && !file && issueDate !== savedIssueDate);
  const needsIssueDate = changeRevisionDate && !issueDate;

  const refresh = () =>
    dispatch(
      drawingApi.util.invalidateTags([
        'Drawing',
        'RecordContext',
        'DocReviews',
        'DrawingRevision',
        'Document',
        'DocumentRequirement',
        'ProjectDocumentPhase',
        'DocumentDashboard',
        'CommandCenterKpis',
        'CommandCenterPortfolio',
        'CommandCenterProjectPhases',
        'CommandCenterDocuments',
      ]),
    );

  const submit = async () => {
    setTried(true);
    const typeOk = isDrawing && isList ? !!effectiveType : true;
    if (
      busy ||
      !projectId ||
      !name.trim() ||
      !typeOk ||
      (fileRequired && !file) ||
      needsIssueDate
    ) {
      return;
    }
    setUploading(true);
    onBusyChange?.(true);
    const people = { ...(drawnBy ? { drawnBy } : {}), ...(checkedBy ? { checkedBy } : {}) };
    try {
      if (isDrawing) {
        let drawingId = existing?.id;
        const details = {
          title: name.trim(),
          ...(hasDrawingLocation ? { roomName: roomName || null } : {}),
          ...(hasDrawingLocation && floorId !== undefined ? { floorId: floorId || null } : {}),
          ...(effectiveType ? { documentTypeId: effectiveType.id } : {}),
          ...(effectiveType?.name ? { discipline: effectiveType.name.slice(0, 100) } : {}),
          remarks: notes.trim() || null,
          ...people,
        };
        if (!drawingId) {
          const created = await createDrawing({
            projectId,
            ...details,
            remarks: notes.trim() || undefined,
            drawingNumber: nextNumber(),
            phaseCode: effectiveType?.phaseCode || cfg.phaseCode || types[0]?.phaseCode,
          }).unwrap();
          drawingId = created.id;
        } else {
          await updateDrawing({
            id: drawingId,
            data: {
              ...details,
              ...(changeRevisionDate
                ? { revisionIssueDate: { revisionId: savedDrawingRevision.id, issueDate } }
                : {}),
            },
          }).unwrap();
        }
        if (file)
          await addDrawingRevision({
            id: drawingId,
            file,
            data: {
              issueDate,
              remarks: notes.trim(),
              uploadedBy: user?.id,
              uploadedByName: user?.name,
            },
          }).unwrap();
      } else {
        const meta = {
          title: name.trim(),
          ...(effectiveType ? { documentTypeId: effectiveType.id } : {}),
          documentDate: issueDate || undefined,
          remarks: notes.trim(),
          ...(hasArea && floorId !== undefined ? { floorId: floorId || null } : {}),
        };
        const sectionData = { ...sections, drawnBy: drawnBy || null, checkedBy: checkedBy || null };
        if (existing) {
          await updateDocument({
            id: existing.id,
            data: { ...meta, sections: sectionData },
          }).unwrap();
          if (file)
            await addVersion({
              documentId: existing.id,
              data: { remarks: notes.trim() },
              file,
            }).unwrap();
        } else {
          const created = await createDocument({
            data: { projectId, ...meta, visibility: 'internal', docType: 'upload' },
            file,
          }).unwrap();
          const id = (created?.data || created)?.id;
          if (id && (drawnBy || checkedBy))
            await updateDocument({ id, data: { sections: sectionData } }).unwrap();
        }
      }
      refresh();
      toast.success(
        editing
          ? file
            ? `${name.trim()} — ${versionLabel} uploaded`
            : 'Changes saved'
          : existing
            ? `${name.trim()} — ${versionLabel} uploaded`
            : `${name.trim()} uploaded (${versionLabel})`,
      );
      onDone?.({ projectId });
    } catch (e) {
      const action = file ? 'upload the file' : 'save the changes';
      toast.error(requestErrorMessage(e, `Could not ${action}. Try again.`, { upload: Boolean(file) }));
    } finally {
      setUploading(false);
      onBusyChange?.(false);
    }
  };

  const people = (value, set, label) => (
    <Field label={label}>
      <SelectInput value={value} disabled={busy} onChange={(e) => set(e.target.value)}>
        <option value="">—</option>
        {users.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name || u.email}
          </option>
        ))}
      </SelectInput>
    </Field>
  );

  const categoryLabel = isDrawing ? 'Drawing category' : 'Document';
  return (
    <div className="sdu" data-testid="file-upload-form">
      {!fixedProject && !editing && projectsError && (
        <p role="alert">Could not load projects. <button type="button" className="underline" onClick={retryProjects}>Retry</button></p>
      )}
      {isList && typesError && (
        <p role="alert">Could not load {isDrawing ? 'drawing categories' : 'document types'}. <button type="button" className="underline" onClick={retryTypes}>Retry</button></p>
      )}
      <div className="inos-form-grid">
        <Field label="Project" required error={tried && !projectId ? 'Choose a project' : null}>
          <SelectInput
            value={projectId}
            disabled={!!fixedProject || editing || busy}
            onChange={(e) => {
              setProjectId(e.target.value);
              setRoomName('');
              setFloorId(undefined);
            }}
            data-testid="sdu-project"
          >
            <option value="">Select project</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectInput>
        </Field>
        {isList ? (
          <UploadTypePicker
            label={categoryLabel}
            placeholder={isDrawing ? 'Select a category (e.g. Electrical)' : 'Select a Document'}
            required={isDrawing}
            types={types}
            value={effectiveType?.id || ''}
            onSelect={(id, option) => {
              setTypeId(id);
              setCategory(option || null);
              if (!isDrawing && nameInput === null) setName(null);
            }}
            phaseCode={cfg.phaseCode}
            targetType={cfg.target}
            disabled={busy}
            onCreatingChange={(v) => {
              setCreating(v);
              onBusyChange?.(v);
            }}
            testId="sdu-category"
          />
        ) : (
          <Field label={categoryLabel}>
            <TextInput value={effectiveType?.name || cfg.name} disabled />
          </Field>
        )}
        {hasArea && (
          <DrawingAreaPicker
            projectId={projectId}
            value={floorId ?? existing?.floorId}
            onChange={setFloorId}
            disabled={busy}
            forDocument={!isDrawing}
          />
        )}
        {hasDrawingLocation && (
          <DrawingRoomPicker
            projectId={projectId}
            value={roomName}
            onChange={setRoomName}
            disabled={busy}
          />
        )}
        <Field
          label={isDrawing ? 'Drawing Name' : 'Document Name'}
          required
          error={
            tried && !name.trim()
              ? 'Enter a name'
              : tried && isDrawing && isList && !effectiveType
                ? 'Choose a drawing category'
                : null
          }
          hint={
            existing && !editing
              ? `${existing.title || cfg.name} is already uploaded — this file becomes ${versionLabel}.`
              : isDrawing && isList && !editing
                ? 'Each upload is a separate drawing (Rev 0). Update a drawing from its own page.'
                : null
          }
        >
          <TextInput
            value={name}
            maxLength={255}
            disabled={busy}
            placeholder={isDrawing ? 'e.g. Ground floor power layout' : 'e.g. Concept design 02'}
            onChange={(e) => setName(e.target.value)}
            data-testid="sdu-name"
          />
        </Field>
        <Field
          label="Issue Date"
          htmlFor="upload-issue-date"
          hint={
            savedDrawingRevision && !file && !focusFile
              ? `${formatRevision(savedDrawingRevision.revision)}`
              : undefined
          }
          error={tried && needsIssueDate ? 'Enter an issue date' : undefined}
        >
          <TextInput
            id="upload-issue-date"
            type="date"
            value={issueDate}
            disabled={busy || (isDrawing && editing && !savedDrawingRevision && !file)}
            onChange={(e) => setIssueDate(e.target.value)}
          />
        </Field>
        {people(drawnBy, setDrawnBy, 'Drawn by')}
        {people(checkedBy, setCheckedBy, 'Checked by')}
      </div>
      <Field label="Notes" optional>
        <TextArea
          rows={2}
          value={notes}
          disabled={busy}
          onChange={(e) => setNotes(e.target.value)}
        />
      </Field>
      <Field
        label={editing ? `New ${versionTerm} (${versionLabel})` : 'File'}
        required={fileRequired}
        optional={!fileRequired}
        hint={editing ? 'Leave empty to only save the details above.' : null}
        error={tried && fileRequired && !file ? 'Choose a file' : null}
      >
        <label
          className={`sdu-file ${file ? 'has-file' : ''} ${focusFile && !file ? 'is-focus' : ''}`}
        >
          <FileUp size={18} aria-hidden />
          <span className="sdu-file__name">
            {file
              ? `${file.name} · ${formatBytes(file.size)}`
              : isDrawing
                ? 'Choose a PDF, DWG, DXF, JPG or PNG'
                : 'Choose a file'}
          </span>
          <input
            type="file"
            hidden
            accept={isDrawing ? ACCEPT : undefined}
            disabled={busy}
            onChange={(e) => {
              pickFile(e.target.files?.[0]);
              e.target.value = '';
            }}
            data-testid="sdu-file"
          />
        </label>
      </Field>
      <div className="sdu-actions">
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button
          variant="primary"
          icon={editing && !file ? Save : CloudUpload}
          onClick={submit}
          loading={uploading}
          disabled={creating}
          data-testid="sdu-submit"
        >
          {uploading
            ? 'Uploading…'
            : editing
              ? file
                ? `Save & upload ${versionLabel}`
                : 'Save changes'
              : existing
                ? `Upload as ${versionLabel}`
                : `Upload (${versionLabel})`}
        </Button>
      </div>
    </div>
  );
}
