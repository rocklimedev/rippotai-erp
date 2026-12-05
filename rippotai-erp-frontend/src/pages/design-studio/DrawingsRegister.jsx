import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, CloudUpload, FileStack, Folder } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, EmptyState, Page, PageHeader, Pill, SearchInput, SelectInput } from '@/components/inos';
import { useGetDocCapabilitiesQuery } from '@/api/doc-flow/doc-flow.api';
import { useGetDocumentTypesQuery } from '@/api/documents/document.api';
import { useApproveDrawingMutation, useGetDrawingsQuery } from '@/api/documents/drawing.api';
import { useGetProjectsQuery } from '@/api/projects/project.api';
import { useAuth } from '@/context/AuthContext';
import DrawingAdvancedFilters from '@/components/projects/upload-docs/DrawingAdvancedFilters';
import { drawingFilterData, EMPTY_DRAWING_FILTERS, matchesDrawingFilters } from '@/components/projects/upload-docs/drawingFilters';
import { asList } from '@/components/projects/upload-docs/uploadDocs';
import { FileThumb } from './DrawingBits';
import { createdAt, drawingPhaseCode, formatDate, PHASES, sortedRevisions, STATUSES, statusTone, updatedAt } from './drawingUtils';
import './drawings.css';

const REGISTER_PATH = '/design/dock';
const UNCATEGORIZED = 'uncategorized';
const EMPTY = [];

function ApproveDrawingButton({ drawing, latest }) {
  const { data: approval } = useGetDocCapabilitiesQuery({ type: 'drawing', id: drawing.id });
  const { user } = useAuth();
  const [approveDrawing, { isLoading }] = useApproveDrawingMutation();
  if (
    !approval?.canReview ||
    !user?.permissions?.includes('documents:approve') ||
    ['Approved', 'Superseded'].includes(drawing.status) ||
    (!latest?.url && !latest?.storageFilename)
  ) return null;

  async function approve() {
    try {
      await approveDrawing(drawing.id).unwrap();
      toast.success('Drawing approved. Command Center checks updated.');
    } catch (error) {
      toast.error(error?.data?.message || 'Could not approve drawing');
    }
  }

  return (
    <Button size="sm" variant="soft" icon={CheckCircle2} disabled={isLoading} onClick={approve}>
      {isLoading ? 'Approving…' : 'Approve drawing'}
    </Button>
  );
}

export default function DrawingsRegister() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const projectId = params.get('project') || '';
  const phase = params.get('phase') || '';
  const folderId = params.get('folder');
  const drawingId = params.get('drawing');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [advancedFilters, setAdvancedFilters] = useState(EMPTY_DRAWING_FILTERS);
  const [shown, setShown] = useState(30);

  const drawings = useGetDrawingsQuery(projectId ? { projectId } : {});
  const { data: typeData } = useGetDocumentTypesQuery({ targetType: 'DRAWING', isActive: true });
  const { data: projectData } = useGetProjectsQuery({});
  const allDrawings = drawings.currentData ?? EMPTY;
  const rows = useMemo(
    () => phase ? allDrawings.filter((drawing) => drawingPhaseCode(drawing) === phase) : allDrawings,
    [allDrawings, phase],
  );
  const projects = useMemo(() => asList(projectData), [projectData]);
  const projectNames = useMemo(() => new Map(projects.map((project) => [project.id, project.name])), [projects]);
  const types = useMemo(() => new Map(asList(typeData).map((type) => [type.id, type])), [typeData]);
  const filterRows = useMemo(() => new Map(rows.map((drawing) => [
    drawing.id,
    drawingFilterData(drawing, {
      categoryName: types.get(drawing.documentTypeId || drawing.document_type_id)?.name,
    }),
  ])), [rows, types]);

  const { folders, foldersById } = useMemo(() => {
    const byId = new Map([...types.values()].filter((type) => !phase || type.phaseCode === phase).map((type) => [
      type.id,
      { id: type.id, name: type.name, documentType: type, drawings: [], matching: [] },
    ]));
    const search = query.trim().toLowerCase();
    const sorted = [...rows].sort((a, b) => new Date(updatedAt(b) || 0) - new Date(updatedAt(a) || 0));

    for (const drawing of sorted) {
      const data = filterRows.get(drawing.id);
      const type = drawing.documentType;
      const category = data.category;
      const id = drawing.documentTypeId || drawing.document_type_id || type?.id || category?.id || UNCATEGORIZED;
      if (!byId.has(id)) {
        byId.set(id, {
          id,
          name: category?.name || (id === UNCATEGORIZED ? 'Uncategorized' : 'Unnamed category'),
          documentType: type,
          drawings: [],
          matching: [],
        });
      }
      const folder = byId.get(id);
      folder.drawings.push(drawing);
      if (
        (!status || (drawing.status || 'Draft') === status) &&
        matchesDrawingFilters(data, advancedFilters) &&
        (!search || [
          drawing.drawingNumber, drawing.title, drawing.discipline, drawing.roomName,
          drawing.area?.name, projectNames.get(drawing.projectId), folder.name,
        ].some((value) => String(value ?? '').toLowerCase().includes(search)))
      ) folder.matching.push(drawing);
    }

    return { folders: [...byId.values()].sort((a, b) => a.name.localeCompare(b.name)), foldersById: byId };
  }, [advancedFilters, filterRows, phase, projectNames, query, rows, status, types]);

  const folder = foldersById.get(folderId);
  const drawing = folder?.drawings.find(({ id }) => id === drawingId);
  const revisions = sortedRevisions(drawing);
  const filtersActive = Boolean(query.trim() || status || Object.values(advancedFilters).some(Boolean));
  const visibleFolders = filtersActive ? folders.filter((item) => item.matching.length) : folders;
  const drawingName = drawing?.title || drawing?.drawingNumber || 'Untitled drawing';

  function registerHref(nextFolder, nextDrawing, nextProject = projectId, nextPhase = phase) {
    const next = new URLSearchParams();
    if (nextProject) next.set('project', nextProject);
    if (nextPhase) next.set('phase', nextPhase);
    if (nextFolder) next.set('folder', nextFolder);
    if (nextDrawing) next.set('drawing', nextDrawing);
    return next.toString() ? `${REGISTER_PATH}?${next}` : REGISTER_PATH;
  }

  function detailsHref(revision) {
    const next = new URLSearchParams({ back: registerHref(folder.id, drawing.id) });
    if (revision) next.set('revision', revision.id);
    return `/design-studio/${drawing.id}?${next}`;
  }

  function openFolder(nextFolder, nextDrawing) {
    setShown(30);
    navigate(registerHref(nextFolder, nextDrawing));
  }

  const uploadParams = new URLSearchParams();
  if (projectId) uploadParams.set('project', projectId);
  if (folder && types.has(folder.id)) uploadParams.set('documentTypeId', folder.id);
  const uploadPhase = folder?.documentType?.phaseCode || phase;
  if (uploadPhase) uploadParams.set('phase', uploadPhase);
  const uploadHref = `/design-studio/upload${uploadParams.toString() ? `?${uploadParams}` : ''}`;
  const breadcrumbTrail = [
    { label: 'Home', to: '/dashboard' },
    { label: 'Design', to: '/design' },
    { label: 'Drawing register', to: registerHref() },
  ];
  if (folder) breadcrumbTrail.push({ label: folder.name, to: registerHref(folder.id) });
  if (drawing) breadcrumbTrail.push({ label: drawingName });

  return (
    <Page>
      <PageHeader
        breadcrumbTrail={breadcrumbTrail}
        title="Drawing register"
        actions={<Button variant="primary" icon={CloudUpload} onClick={() => navigate(uploadHref)}>Upload drawings</Button>}
      />

      {!drawing && (
        <>
          <div className="ds-filters">
            <SearchInput value={query} onChange={setQuery} placeholder="Search drawings…" />
            <SelectInput
              value={projectId}
              aria-label="Project"
              placeholder="All projects"
              onChange={(event) => {
                setShown(30);
                navigate(registerHref(folder?.id, undefined, event.target.value), { replace: true });
                setAdvancedFilters((filters) => ({ ...filters, area: '', category: '' }));
              }}
            >
              {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
            </SelectInput>
            <SelectInput
              value={phase}
              aria-label="Drawing phase"
              placeholder="All phases"
              onChange={(event) => {
                setShown(30);
                navigate(registerHref(undefined, undefined, projectId, event.target.value), { replace: true });
                setAdvancedFilters((filters) => ({ ...filters, area: '', category: '' }));
              }}
            >
              {PHASES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </SelectInput>
            <SelectInput value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Status" placeholder="All statuses">
              {STATUSES.map((value) => <option key={value} value={value}>{value}</option>)}
            </SelectInput>
          </div>
          <DrawingAdvancedFilters
            rows={[...filterRows.values()]}
            categoryOptions={folders.filter((item) => item.id !== UNCATEGORIZED)}
            filters={advancedFilters}
            onChange={setAdvancedFilters}
          />
        </>
      )}

      {drawings.isLoading || (drawings.isFetching && !drawings.currentData) ? (
        <Card><p role="status">Loading drawings…</p></Card>
      ) : drawings.isError ? (
        <Card><EmptyState title="Couldn't load drawings" action={<Button onClick={drawings.refetch}>Retry</Button>} /></Card>
      ) : drawing ? (
        <Card
          title={drawingName}
          subtitle={[drawing.drawingNumber, projectNames.get(drawing.projectId)].filter(Boolean).join(' · ')}
          actions={<Button variant="secondary" onClick={() => navigate(detailsHref())}>Drawing details</Button>}
        >
          {revisions.length ? (
            <ul className="ds-register-files" aria-label="Saved revisions">
              {revisions.map((revision, index) => (
                <li key={revision.id}>
                  <FileThumb name={revision.filename} mime={revision.mime} size="sm" />
                  <div className="ds-register-entry-text">
                    <Link to={detailsHref(revision)}>{revision.filename || 'Drawing file'}</Link>
                    <span>{[revision.revision && `Rev ${revision.revision}`, formatDate(createdAt(revision))].filter(Boolean).join(' · ')}</span>
                  </div>
                  {index === 0 && <Pill tone="info" size="sm">Latest</Pill>}
                </li>
              ))}
            </ul>
          ) : <EmptyState icon={FileStack} title="No revisions saved" />}
        </Card>
      ) : folder?.matching.length ? (
        <Card flush>
          <ul className="ds-register-files" aria-label="Drawings in this category">
            {folder.matching.slice(0, shown).map((item) => {
              const versions = sortedRevisions(item);
              return (
                <li key={item.id} data-testid={`drawing-row-${item.id}`}>
                  <Folder className="ds-register-folder-icon" size={22} aria-hidden="true" />
                  <div className="ds-register-entry-text">
                    <Link to={registerHref(folder.id, item.id)}>{item.title || item.drawingNumber || 'Untitled drawing'}</Link>
                    <span>{[item.drawingNumber, projectNames.get(item.projectId), `${versions.length} ${versions.length === 1 ? 'revision' : 'revisions'}`].filter(Boolean).join(' · ')}</span>
                  </div>
                  <Pill tone={statusTone(item.status)} size="sm">{item.status || 'Draft'}</Pill>
                  <ApproveDrawingButton drawing={item} latest={versions[0]} />
                </li>
              );
            })}
          </ul>
          {folder.matching.length > shown && (
            <div className="ds-register-more"><Button variant="secondary" onClick={() => setShown(shown + 30)}>Show more</Button></div>
          )}
        </Card>
      ) : !folder && visibleFolders.length ? (
        <div className="ds-register-folders">
          {visibleFolders.map((item) => (
            <button type="button" className="ds-register-folder" key={item.id} onClick={() => openFolder(item.id)}>
              <Folder className="ds-register-folder-icon" size={26} aria-hidden="true" />
              <span className="ds-register-entry-text">
                <strong>{item.name}</strong>
                <span>{item.matching.length} {item.matching.length === 1 ? 'drawing' : 'drawings'}</span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState
            icon={Folder}
            title={filtersActive ? 'No drawings match these filters' : folder ? 'This folder is empty' : 'No drawing categories yet'}
            action={filtersActive && (
              <Button variant="soft" onClick={() => {
                setQuery('');
                setStatus('');
                setAdvancedFilters(EMPTY_DRAWING_FILTERS);
              }}>Clear filters</Button>
            )}
          />
        </Card>
      )}
    </Page>
  );
}
