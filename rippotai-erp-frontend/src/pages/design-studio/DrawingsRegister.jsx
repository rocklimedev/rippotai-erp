import { formatRevision } from '@/lib/format-revision';
import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, ChevronRight, CloudUpload, Download, Folder, List } from 'lucide-react';
import { toast } from 'sonner';
import {
  Button,
  Card,
  EmptyState,
  Page,
  PageHeader,
  Pill,
  prettyStatus,
  SearchInput,
  SelectInput,
} from '@/components/inos';
import { useGetDocumentTypesQuery } from '@/api/documents/document.api';
import { useApproveDrawingMutation, useGetDrawingsQuery } from '@/api/documents/drawing.api';
import DrawingReminder from './DrawingReminder';
import { useGetProjectOptionsQuery } from '@/api/projects/project.api';
import { useCanApproveUpload } from '@/hooks/use-approval-access';
import { useAuth } from '@/context/AuthContext';
import { canReviewPendingCategories, drawingAlerts, receivesDrawingAlerts } from './drawingAlerts';
import DrawingAdvancedFilters from '@/components/projects/upload-docs/DrawingAdvancedFilters';
import DocketModal from '@/components/projects/upload-docs/DocketModal';
import {
  drawingFilterData,
  EMPTY_DRAWING_FILTERS,
  matchesDrawingFilters,
} from '@/components/projects/upload-docs/drawingFilters';
import { asList } from '@/components/projects/upload-docs/uploadDocs';
import FileThumbnail, { recordThumbnail } from './FileThumbnail';
import {
  constructionRevision,
  drawingCategory,
  drawingCategoryId,
  drawingPhaseCode,
  latestRevision,
  PHASES,
  sortedRevisions,
  STATUSES,
  statusTone,
  updatedAt,
  WORKING_DRAWINGS_PHASE,
} from './drawingUtils';
import './drawings.css';

const REGISTER_PATH = '/design/dock';
const UNCATEGORIZED = 'uncategorized';
const EMPTY = [];
const DOCKET_CONFIG = { name: 'Drawing docket' };

function ApproveDrawingButton({ drawing, latest }) {
  const canApprove = useCanApproveUpload('drawing', drawing.id);
  const [approveDrawing, { isLoading }] = useApproveDrawingMutation();
  if (
    !canApprove ||
    ['Approved', 'For Construction', 'Superseded'].includes(drawing.status) ||
    (!latest?.url && !latest?.storageFilename)
  )
    return null;

  async function approve() {
    try {
      await approveDrawing(drawing.id).unwrap();
      toast.success('Drawing approved. Command center checks updated.');
    } catch (error) {
      toast.error(error?.data?.message || 'Could not approve drawing');
    }
  }

  return (
    <Button size="sm" variant="soft" icon={CheckCircle2} disabled={isLoading} onClick={approve}>
      {isLoading ? 'Approving…' : 'Approve Drawing'}
    </Button>
  );
}

export default function DrawingsRegister() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const projectId = params.get('project') || '';
  const phase = params.get('phase') || '';
  const constructionOnly = phase === WORKING_DRAWINGS_PHASE && params.get('set') === 'construction';
  const listMode = params.get('view') === 'list';
  const folderId = listMode ? null : params.get('folder');
  const drawingId = params.get('drawing');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [advancedFilters, setAdvancedFilters] = useState(EMPTY_DRAWING_FILTERS);
  const [shown, setShown] = useState(30);
  const [docketOpen, setDocketOpen] = useState(false);

  const drawings = useGetDrawingsQuery(projectId ? { projectId } : {});
  const { data: typeData } = useGetDocumentTypesQuery({ targetType: 'DRAWING', isActive: true });
  const { data: projectData } = useGetProjectOptionsQuery();
  const allDrawings = useMemo(
    () => (drawings.currentData ? asList(drawings.currentData) : EMPTY),
    [drawings.currentData],
  );
  const types = useMemo(() => new Map(asList(typeData).map((type) => [type.id, type])), [typeData]);
  const rows = useMemo(
    () =>
      !phase
        ? allDrawings
        : allDrawings.filter((drawing) => {
            const resolvedPhase =
              drawingPhaseCode(drawing) || drawingCategory(drawing, types)?.phaseCode;
            return (
              resolvedPhase === phase &&
              (!constructionOnly || constructionRevision(drawing, resolvedPhase))
            );
          }),
    [allDrawings, phase, constructionOnly, types],
  );
  const projects = useMemo(() => asList(projectData), [projectData]);
  const projectNames = useMemo(
    () => new Map(projects.map((project) => [project.id, project.name])),
    [projects],
  );
  const filterRows = useMemo(
    () =>
      new Map(
        rows.map((drawing) => [
          drawing.id,
          drawingFilterData(drawing, {
            categoryName: drawingCategory(drawing, types)?.name,
          }),
        ]),
      ),
    [rows, types],
  );

  const { folders, foldersById, matchingDrawings } = useMemo(() => {
    const matchingDrawings = [];
    const byId = new Map(
      [...types.values()]
        .filter((type) => !phase || type.phaseCode === phase)
        .map((type) => [
          type.id,
          { id: type.id, name: type.name, documentType: type, drawings: [], matching: [] },
        ]),
    );
    const search = query.trim().toLowerCase();
    const sorted = [...rows].sort(
      (a, b) => new Date(updatedAt(b) || 0) - new Date(updatedAt(a) || 0),
    );

    for (const drawing of sorted) {
      const data = filterRows.get(drawing.id);
      const type = drawingCategory(drawing, types) || drawing.documentType;
      const category = data.category;
      const id = drawingCategoryId(drawing) || type?.id || category?.id || UNCATEGORIZED;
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
        (!status ||
          (status === 'For Construction'
            ? constructionRevision(drawing, phase || undefined)
            : (drawing.status || 'Draft') === status)) &&
        matchesDrawingFilters(data, advancedFilters) &&
        (!search ||
          [
            drawing.drawingNumber,
            drawing.title,
            drawing.discipline,
            drawing.roomName,
            drawing.area?.name,
            projectNames.get(drawing.projectId),
            folder.name,
            latestRevision(drawing)?.filename,
          ].some((value) =>
            String(value ?? '')
              .toLowerCase()
              .includes(search),
          ))
      ) {
        folder.matching.push(drawing);
        matchingDrawings.push(drawing);
      }
    }

    return {
      folders: [...byId.values()].sort((a, b) => a.name.localeCompare(b.name)),
      foldersById: byId,
      matchingDrawings,
    };
  }, [advancedFilters, filterRows, phase, projectNames, query, rows, status, types]);

  const folder = foldersById.get(folderId);
  const adminReview = canReviewPendingCategories(user);
  const alerts =
    listMode && !constructionOnly && (adminReview || receivesDrawingAlerts(user)) &&
    drawings.isSuccess && !drawings.isError && drawings.currentData && typeData
      ? drawingAlerts(folders.filter(({ id }) => types.has(id)))
      : null;
  const files = listMode ? matchingDrawings : folder?.matching;
  const docketPhase = ['06_TENDER', WORKING_DRAWINGS_PHASE].includes(phase) ? phase : undefined;
  const docketRows = rows.flatMap((item) => {
    const typeId = drawingCategoryId(item);
    const revision = sortedRevisions(item).find(
      (version) => version.storageFilename && (!constructionOnly || version.status === 'For Construction'),
    );
    if (!revision || (!typeId && !docketPhase)) return [];
    return [{
      id: item.id,
      projectId: item.projectId,
      projectName: projectNames.get(item.projectId) || item.project?.name || item.projectId,
      typeId,
      typeName: foldersById.get(typeId)?.name,
      title: item.title || item.drawingNumber,
      version: revision.revision,
      hasFile: true,
    }];
  });
  const drawing = folder?.drawings.find(({ id }) => id === drawingId);
  const filtersActive = Boolean(
    query.trim() || status || Object.values(advancedFilters).some(Boolean),
  );
  const visibleFolders = folders
    .filter(
      (item) => item.matching.length || (!filtersActive && !constructionOnly && !item.drawings.length),
    )
    .sort((a, b) => Number(!a.drawings.length) - Number(!b.drawings.length));
  const listEmptyFolders = listMode ? visibleFolders.filter((item) => !item.drawings.length) : EMPTY;
  const listEmptyFolderIds = new Set(listEmptyFolders.map(({ id }) => id));
  const reviewAlerts = alerts
    ?.map(({ label, items }) => ({
      label,
      items: items.filter(({ id }) => !listEmptyFolderIds.has(id)),
    }))
    .filter(({ items }) => items.length);

  function registerHref(
    nextFolder,
    nextProject = projectId,
    nextPhase = phase,
    issuedOnly = constructionOnly,
    showList = listMode,
  ) {
    const next = new URLSearchParams();
    if (nextProject) next.set('project', nextProject);
    if (nextPhase) next.set('phase', nextPhase);
    if (showList) next.set('view', 'list');
    else if (nextFolder) next.set('folder', nextFolder);
    if (issuedOnly && nextPhase === WORKING_DRAWINGS_PHASE) next.set('set', 'construction');
    return next.toString() ? `${REGISTER_PATH}?${next}` : REGISTER_PATH;
  }

  function detailsHref(id, revisionId) {
    const next = new URLSearchParams({ back: registerHref(folder?.id) });
    if (revisionId) next.set('revision', revisionId);
    return `/design-studio/${encodeURIComponent(id)}?${next}`;
  }

  function openFolder(nextFolder) {
    setShown(30);
    navigate(registerHref(nextFolder));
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
    { label: 'Drawing Register', to: registerHref() },
  ];
  if (folder) breadcrumbTrail.push({ label: folder.name, to: registerHref(folder.id) });
  if (drawing) return <Navigate to={detailsHref(drawing.id)} replace />;

  const categoryReview = reviewAlerts && (reviewAlerts.length > 0 || (adminReview && !alerts.length)) && (
    <Card>
      <strong role="status">
        {adminReview ? 'Pending Drawing Categories' : 'Drawing Categories Needing Attention'} ·{' '}
        {projectId ? projectNames.get(projectId) || 'Selected project' : 'All Projects Combined'}
      </strong>
      {!alerts.length && <p>No pending categories.</p>}
      {adminReview && !projectId && alerts.length > 0 && (
        <p>Select a project to notify its architects and interior designers.</p>
      )}
      {reviewAlerts.map(({ label, items }) => (
        <details className="ds-register-empty-folders" key={label} open={!adminReview && items.length <= 5}>
          <summary>
            <ChevronRight size={16} aria-hidden="true" />
            {label} ({items.length})
          </summary>
          <ul>
            {items.map((item) => (
              <li key={item.id} className="ds-category-review-row">
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setStatus('');
                    setAdvancedFilters(EMPTY_DRAWING_FILTERS);
                    setShown(30);
                    navigate(registerHref(item.id, projectId, phase, false, false));
                  }}
                >
                  {item.name}
                </button>
                {adminReview && projectId && (
                  <DrawingReminder
                    key={projectId}
                    projectId={projectId}
                    projectName={projectNames.get(projectId)}
                    category={item}
                  />
                )}
              </li>
            ))}
          </ul>
        </details>
      ))}
    </Card>
  );

  return (
    <Page>
      <PageHeader
        breadcrumbTrail={breadcrumbTrail}
        title={constructionOnly ? 'On Site Set' : 'Drawing Register'}
        actions={
          <>
            <Button
              variant="secondary"
              icon={Download}
              disabled={!docketRows.length}
              onClick={() => setDocketOpen(true)}
            >
              Download Docket
            </Button>
            <Button variant="primary" icon={CloudUpload} onClick={() => navigate(uploadHref)}>
              Upload Drawings
            </Button>
          </>
        }
      />
      {docketOpen && (
        <DocketModal
          cfg={DOCKET_CONFIG}
          rows={docketRows}
          initialProjectId={projectId}
          initialTradeId={folder?.id}
          phaseCode={docketPhase}
          constructionOnly={constructionOnly}
          onClose={() => setDocketOpen(false)}
        />
      )}
      {phase === WORKING_DRAWINGS_PHASE && (
        <div className="ds-filters">
          <Link
            className="inos-btn inos-btn--secondary inos-btn--sm"
            to={registerHref(undefined, projectId, phase, !constructionOnly)}
          >
            {constructionOnly ? 'All Working Drawings' : 'On Site Set'}
          </Link>
          {constructionOnly && <span>Build from the issued revisions shown here.</span>}
        </div>
      )}

      <>
        <div className="ds-filters">
          <SearchInput value={query} onChange={setQuery} placeholder="Search drawings…" />
          <SelectInput
            value={projectId}
            aria-label="Project"
            placeholder="All Projects"
            onChange={(event) => {
              setShown(30);
              navigate(registerHref(folder?.id, event.target.value), { replace: true });
              setAdvancedFilters((filters) => ({ ...filters, area: '', category: '' }));
            }}
          >
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </SelectInput>
          <SelectInput
            value={phase}
            aria-label="Drawing Phase"
            placeholder="All Phases"
            onChange={(event) => {
              setShown(30);
              navigate(registerHref(undefined, projectId, event.target.value), { replace: true });
              setAdvancedFilters((filters) => ({ ...filters, area: '', category: '' }));
            }}
          >
            {PHASES.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectInput>
          <SelectInput
            style={{ marginLeft: 'auto' }}
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            aria-label="Status"
            placeholder="All Statuses"
          >
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {prettyStatus(value)}
              </option>
            ))}
          </SelectInput>
          <div role="group" aria-label="Drawing View" className="ds-filters ds-register-view">
            {[false, true].map((showList) => (
              <Button
                key={String(showList)}
                icon={showList ? List : Folder}
                variant={showList === listMode ? 'primary' : 'secondary'}
                aria-pressed={showList === listMode}
                onClick={() => {
                  if (showList === listMode) return;
                  setShown(30);
                  navigate(registerHref(undefined, projectId, phase, constructionOnly, showList));
                }}
              >
                {showList ? 'List' : 'Folders'}
              </Button>
            ))}
          </div>
        </div>
        <DrawingAdvancedFilters
          rows={[...filterRows.values()]}
          categoryOptions={folders.filter((item) => item.id !== UNCATEGORIZED)}
          filters={advancedFilters}
          onChange={setAdvancedFilters}
        />
      </>

      {!adminReview && categoryReview}
      {drawings.isLoading || (drawings.isFetching && !drawings.currentData) ? (
        <Card>
          <p role="status">Loading drawings…</p>
        </Card>
      ) : drawings.isError ? (
        <Card>
          <EmptyState
            title="Couldn't Load Drawings"
            action={<Button onClick={drawings.refetch}>Retry</Button>}
          />
        </Card>
      ) : files?.length || listEmptyFolders.length ? (
        <Card flush>
          <ul className="ds-register-files" aria-label={listMode ? 'Drawings and empty categories' : 'Drawings in This Category'}>
            {files.slice(0, shown).map((item) => {
              const versions = sortedRevisions(item);
              const issued = constructionRevision(item, phase || undefined);
              const completed = constructionOnly || ['Approved', 'For Construction'].includes(item.status);
              const previewRevision = constructionOnly ? issued : versions[0];
              return (
                <li key={item.id} data-testid={`drawing-row-${item.id}`}>
                  <Link
                    className="ds-register-file-link"
                    to={detailsHref(item.id, constructionOnly ? issued?.id : undefined)}
                  >
                    <FileThumbnail file={recordThumbnail('drawing', item, previewRevision)} />
                    <span className="ds-register-entry-text">
                      <strong>{item.title || item.drawingNumber || 'Untitled Drawing'}</strong>
                      <span>
                        {[
                          previewRevision?.filename || item.drawingNumber,
                          listMode && filterRows.get(item.id)?.category?.name,
                          projectNames.get(item.projectId),
                          `${versions.length} ${versions.length === 1 ? 'revision' : 'revisions'}`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                  </Link>
                  {listMode && item.status !== 'Superseded' && (
                    <Pill tone={completed ? 'ok' : 'mute'} size="sm">
                      {completed ? 'Completed' : 'Incomplete'}
                    </Pill>
                  )}
                  {!constructionOnly && (item.status !== 'For Construction' || (listMode && !issued)) && (
                    <Pill tone={statusTone(item.status)} size="sm">
                      {prettyStatus(item.status || 'Draft')}
                    </Pill>
                  )}
                  {issued && (
                    <Link to={detailsHref(item.id, issued.id)}>
                      <Pill tone="ok" size="sm">
                        On Site · {formatRevision(issued.revision)}
                      </Pill>
                    </Link>
                  )}
                  {!constructionOnly && (
                    <ApproveDrawingButton drawing={item} latest={versions[0]} />
                  )}
                </li>
              );
            })}
            {files.length > shown && (
              <li className="ds-register-more">
                <Button variant="secondary" onClick={() => setShown(shown + 30)}>
                  Show More
                </Button>
              </li>
            )}
            {listEmptyFolders.map((item) => (
              <li key={`folder-${item.id}`} className="ds-register-file--empty">
                <Link
                  className="ds-register-file-link"
                  to={registerHref(item.id, projectId, phase, false, false)}
                  onClick={() => setShown(30)}
                >
                  <Folder className="ds-register-folder-icon" size={26} aria-hidden="true" />
                  <span className="ds-register-entry-text">
                    <strong>{item.name}</strong>
                    <span>0 drawings</span>
                  </span>
                </Link>
                <Pill tone="mute" size="sm">Not Started</Pill>
                {adminReview && projectId && alerts && types.has(item.id) && (
                  <DrawingReminder
                    key={`${projectId}-${item.id}`}
                    projectId={projectId}
                    projectName={projectNames.get(projectId)}
                    category={item}
                  />
                )}
              </li>
            ))}
          </ul>
        </Card>
      ) : !listMode && !folder && visibleFolders.length ? (
        <div className="ds-register-folders">
          {visibleFolders.map((item) => {
            const example = item.matching.find((record) => {
              const revision = constructionOnly
                ? constructionRevision(record, phase)
                : latestRevision(record);
              return revision?.storageFilename || revision?.url;
            });
            return (
              <button
                type="button"
                className={`ds-register-folder${item.drawings.length ? '' : ' ds-register-folder--empty'}`}
                key={item.id}
                onClick={() => openFolder(item.id)}
              >
                {example ? (
                  <FileThumbnail
                    file={recordThumbnail(
                      'drawing',
                      example,
                      constructionOnly ? constructionRevision(example, phase) : undefined,
                    )}
                  />
                ) : (
                  <Folder className="ds-register-folder-icon" size={26} aria-hidden="true" />
                )}
                <span className="ds-register-entry-text">
                  <strong>{item.name}</strong>
                  <span>
                    {item.matching.length} {item.matching.length === 1 ? 'drawing' : 'drawings'}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <Card>
          <EmptyState
            icon={listMode ? List : Folder}
            title={
              filtersActive
                ? 'No Drawings Match These Filters'
                : constructionOnly
                  ? 'No drawings issued to site'
                  : folder
                    ? 'This folder is empty'
                    : listMode
                      ? 'No drawings yet'
                      : 'No drawing categories yet'
            }
            action={
              filtersActive && (
                <Button
                  variant="soft"
                  onClick={() => {
                    setQuery('');
                    setStatus('');
                    setAdvancedFilters(EMPTY_DRAWING_FILTERS);
                  }}
                >
                  Clear Filters
                </Button>
              )
            }
          />
        </Card>
      )}
      {adminReview && categoryReview}
    </Page>
  );
}
