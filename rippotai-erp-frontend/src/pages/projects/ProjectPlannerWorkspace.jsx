import { useEffect, useRef, useState } from 'react';
import PlannerDocument from '../../components/projects/PlannerDocument';
import { OFFSCREEN_STYLE } from '@/components/print-document/commerce';
import { useParams, useSearchParams } from 'react-router-dom';
import RecordContext from '@/components/record-context/RecordContext';
import { useRecordInfo } from '@/components/record-context/useRecordInfo';
import { toast } from 'sonner';
import { AlertCircle, Download, FileDown, Layers, Loader2, MapPin, RefreshCw, Trash2 } from 'lucide-react';

import { Page, PageHeader, Card, Button, Field, Tabs, EmptyState, SelectInput, TextInput } from '@/components/inos';
import { Modal, Skeleton } from '@/components/projects/_projects-ui';
import { useAccess } from '@/hooks/use-permission';
import PlannerFloorSelect from '@/components/projects/PlannerFloorSelect';
import { appConfirm } from '@/lib/app-dialog';

import { useGetProjectsQuery } from '../../api/projects/project.api';

import {
  useGetPlannerByIdQuery,
  useGetProjectPlannerOverviewQuery,
  useInitializeProjectPlannersMutation,
  useGeneratePlannerFromTemplateMutation,
  useDownloadPlannerWorkbookMutation,
  useCreateLocationMutation,
  useUpdateLocationMutation,
  useDeleteLocationMutation,
} from '../../api/documents/project-planner.api';

import { PlannerWorkbook } from '../../components/projects/PlannerWorkbook';
import {
  activePlannerView,
  availablePlannerViews,
  ALL_FLOORS,
  UNASSIGNED_FLOOR,
  projectFloors,
  plannerLocationGroups,
  normalizeView,
  viewCounts,
  viewRows,
} from '../../components/projects/plannerModel';
import { downloadPlannerPdf } from '../../components/projects/plannerWorkbookPdf';

// ============================================================
// HELPERS
// ============================================================

const array = (response) => (Array.isArray(response) ? response : response?.data || []);

function FloorWorkbook({ overview, view, refresh }) {
  const { can } = useAccess();
  const [filter, setFilter] = useState(ALL_FLOORS);
  const [adding, setAdding] = useState(null);
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState('');
  const [createLocation, { isLoading: creating }] = useCreateLocationMutation();
  const [updateLocation, { isLoading: moving }] = useUpdateLocationMutation();
  const [deleteLocation, { isLoading: deleting }] = useDeleteLocationMutation();
  const floors = projectFloors(overview.locations);
  const groups = plannerLocationGroups(floors);
  const selected = floors.find(({ id }) => id === filter);
  const floorFilter = selected || filter === UNASSIGNED_FLOOR
    ? filter : ALL_FLOORS;
  const activeFloorId = selected?.type === 'FLOOR' ? selected.id : selected?.parentFloorId;
  const unplacedSpace = groups.unplacedSpaces.find(({ id }) => id === filter);
  const locationName = { AREA: 'area', FLOOR: 'floor', ROOM: 'space' }[adding];
  const selectedType = { AREA: 'Area', FLOOR: 'Floor', ROOM: 'Space' }[selected?.type];

  function openAdd(type) {
    setName('');
    setParentId(activeFloorId || groups.floors[0]?.id || '');
    setAdding(type);
  }

  async function addLocation(event) {
    event.preventDefault();
    const newName = name.trim();
    if (!newName || creating || (adding === 'ROOM' && !parentId)) return;
    const parent = adding === 'ROOM' ? parentId : null;
    if (floors.some((location) =>
      location.type === adding &&
      (location.parent_id || null) === parent &&
      location.name.toLowerCase() === newName.toLowerCase()
    )) {
      toast.error(`A ${locationName} with this name already exists here`);
      return;
    }
    try {
      const response = await createLocation({
        projectId: overview.project.id,
        data: { type: adding, name: newName, ...(parent ? { parent_id: parent } : {}) },
      }).unwrap();
      await refresh();
      setFilter((response?.data ?? response).id);
      setAdding(null);
    } catch (error) {
      toast.error(error?.data?.message || `Could not add the ${locationName}`);
    }
  }

  async function moveSpace(floorId) {
    if (!floorId || !unplacedSpace || moving) return;
    try {
      await updateLocation({ id: unplacedSpace.id, data: { parent_id: floorId } }).unwrap();
      await refresh();
    } catch (error) {
      toast.error(error?.data?.message || 'Could not move the space to the floor');
    }
  }

  async function removeSelectedLocation() {
    if (!selected || !selectedType || deleting || !can('project-planners', 'delete')) return;
    const confirmed = await appConfirm(
      `Delete "${selected.name}"? Child locations will be kept and moved up one level. Linked planner rows, documents and drawings will be unassigned, and tracking specific to this location will be removed.`,
      { title: `Delete ${selectedType}`, confirmLabel: `Delete ${selectedType}`, tone: 'danger' },
    );
    if (!confirmed) return;
    try {
      await deleteLocation({ projectId: overview.project.id, id: selected.id }).unwrap();
      setFilter(ALL_FLOORS);
      await refresh();
      toast.success(`${selectedType} deleted`);
    } catch (error) {
      toast.error(error?.data?.message || `Could not delete the ${selectedType.toLowerCase()}`);
    }
  }

  return (
    <>
      <Card title="Area / Floor" actions={(
        <>
          {can('project-planners', 'create') && (
            <>
              <Button icon={Layers} disabled={deleting} onClick={() => openAdd('AREA')}>Add Area</Button>
              <Button variant="secondary" disabled={deleting} onClick={() => openAdd('FLOOR')}>Add Floor</Button>
              <Button variant="secondary" onClick={() => openAdd('ROOM')} disabled={deleting || !groups.floors.length}>Add Space</Button>
            </>
          )}
          {selectedType && can('project-planners', 'delete') && (
            <Button variant="danger" icon={Trash2} disabled={deleting || moving || creating} onClick={removeSelectedLocation}>
              {deleting ? 'Deleting…' : `Delete ${selectedType}`}
            </Button>
          )}
        </>
      )}>
        <PlannerFloorSelect
          floors={floors}
          value={floorFilter}
          onChange={setFilter}
          label="Select Area / Floor or Combined Area"
          filterMode
          disabled={deleting}
        />
        {unplacedSpace && groups.floors.length > 0 && can('project-planners', 'update') && (
          <Field label={`Move ${unplacedSpace.name} to a floor`} htmlFor="planner-move-space">
            <SelectInput id="planner-move-space" value="" placeholder="Choose a Floor" disabled={moving || deleting}
              onChange={(event) => moveSpace(event.target.value)}>
              {groups.floors.map((floor) => <option key={floor.id} value={floor.id}>{floor.name}</option>)}
            </SelectInput>
          </Field>
        )}
      </Card>
      <PlannerWorkbook overview={overview} view={view} refresh={refresh} floors={floors} floorFilter={floorFilter} />
      {adding && (
        <Modal open title={`Add ${locationName}`} onClose={() => { if (!creating) setAdding(null); }}>
          <form onSubmit={addLocation}>
            {adding === 'ROOM' && (
              <Field label="Floor" required htmlFor="planner-space-floor">
                <SelectInput id="planner-space-floor" value={parentId} required disabled={creating}
                  onChange={(event) => setParentId(event.target.value)}>
                  {groups.floors.map((floor) => <option key={floor.id} value={floor.id}>{floor.name}</option>)}
                </SelectInput>
              </Field>
            )}
            <Field label="Name" htmlFor="planner-floor-name">
              <TextInput id="planner-floor-name" value={name} maxLength={255} required disabled={creating}
                onChange={(event) => setName(event.target.value)} />
            </Field>
            <Button type="submit" variant="primary" disabled={!name.trim() || creating || (adding === 'ROOM' && !parentId)}>
              Add {locationName}
            </Button>
          </form>
        </Modal>
      )}
    </>
  );
}

// ============================================================
// COMPONENT
// ============================================================

export function ProjectPlannerWorkspace() {
  const params = useParams();
  const recordInfo = useRecordInfo('project-planner', params.plannerId);

  // ==========================================================
  // STATE
  // ==========================================================

  const [searchParams, setSearchParams] = useSearchParams();
  const selectedProject = searchParams.get('projectId') || searchParams.get('project_id') || '';
  const requestedView = searchParams.get('view');
  const setSelectedProject = (id) => setSearchParams((previous) => {
    const next = new URLSearchParams(previous);
    next.delete('project_id');
    if (id) next.set('projectId', id);
    else next.delete('projectId');
    return next;
  }, { replace: true });
  const setView = (name) => setSearchParams((previous) => {
    const next = new URLSearchParams(previous);
    next.delete('sequence');
    next.set('view', name);
    return next;
  }, { replace: true });

  const [busy, setBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const pdfRef = useRef(null);

  // ==========================================================
  // PLANNER
  // ==========================================================

  const { data: plannerResponse } = useGetPlannerByIdQuery(params.plannerId, {
    skip: !params.plannerId,
  });

  const planner = plannerResponse?.data || plannerResponse;

  const projectId = params.projectId || planner?.project_id || selectedProject;

  // ==========================================================
  // PROJECTS
  // ==========================================================

  const { data: projects, isLoading: projectsLoading } = useGetProjectsQuery();

  // ==========================================================
  // OVERVIEW
  // ==========================================================

  const {
    currentData: response,
    isFetching,
    error,
    refetch,
  } = useGetProjectPlannerOverviewQuery(projectId, {
    skip: !projectId,
    refetchOnMountOrArgChange: true,
  });

  const overview = response?.data || response;
  const views = availablePlannerViews(overview);
  const view = activePlannerView(overview, requestedView);
  const designOnly = overview?.project?.planner_mode === 'DESIGN';

  // A saved Build/Procurement URL must also land on Design for a Design-only project.
  useEffect(() => {
    if (designOnly && normalizeView(requestedView) !== 'Design') {
      setSearchParams((previous) => {
        const next = new URLSearchParams(previous);
        next.delete('sequence');
        next.set('view', 'Design');
        return next;
      }, { replace: true });
    }
  }, [designOnly, requestedView, setSearchParams]);

  // ==========================================================
  // MUTATIONS
  // ==========================================================

  const [initialize] = useInitializeProjectPlannersMutation();

  const [generate] = useGeneratePlannerFromTemplateMutation();

  const [download, { isLoading: downloading }] = useDownloadPlannerWorkbookMutation();

  // ==========================================================
  // INITIALIZE / SYNC
  // ==========================================================

  const initializePlanner = async () => {
    if (!projectId) {
      toast.error('Please select a project');
      return;
    }

    setBusy(true);

    try {
      const planners = array(
        await initialize({
          projectId,
          data: {},
        }).unwrap(),
      );

      if (!planners?.length || !planners[0]?.id) {
        throw new Error('Planner initialization did not return a planner');
      }

      await generate({
        plannerId: planners[0].id,
        data: {},
      }).unwrap();

      await refetch();

      toast.success('Project planner updated');
    } catch (err) {
      toast.error(err?.data?.message || err?.message || 'Could not initialize planner');
    } finally {
      setBusy(false);
    }
  };

  // ==========================================================
  // DOWNLOAD PDF
  // ==========================================================

  const handleDownloadPdf = async () => {
    setPdfBusy(true);

    try {
      await downloadPlannerPdf(() => pdfRef.current, overview?.project?.name, view);

      toast.success('PDF downloaded');
    } catch (err) {
      toast.error(err?.message || 'Could not download PDF');
    } finally {
      setPdfBusy(false);
    }
  };

  // ==========================================================
  // DOWNLOAD EXCEL
  // ==========================================================

  const handleDownloadExcel = async () => {
    if (!projectId) {
      return;
    }

    try {
      await download(projectId).unwrap();

      toast.success('Workbook downloaded');
    } catch (err) {
      toast.error(err?.data?.message || 'Could not download workbook');
    }
  };

  // ==========================================================
  // PROJECT LIST
  // ==========================================================

  const projectList = array(projects);

  // ==========================================================
  // RENDER
  // ==========================================================

  const projectName =
    overview?.project?.name || projectList.find((pr) => String(pr.id) === String(projectId))?.name;
  const hasProjectPlanner = overview?.planners?.some(
    (plannerItem) => plannerItem.type === 'PROJECT',
  );

  return (
    <Page>
      <PageHeader
        crumbs={[
          { label: 'Projects', to: '/projects' },
          { label: 'Planners', to: '/projects/planner/list' },
          { label: projectName || 'Planner' },
        ]}
        title={projectName ? `${projectName} planner` : 'Project Planner'}
        info={params.plannerId ? recordInfo : undefined}
        actions={
          <>
            {overview?.planners?.length > 0 && (
              <Button
                variant="secondary"
                icon={pdfBusy ? Loader2 : FileDown}
                disabled={pdfBusy || isFetching || busy}
                onClick={handleDownloadPdf}
              >
                {pdfBusy ? 'Preparing PDF…' : 'Download PDF'}
              </Button>
            )}
            {projectId && (
              <Button
                variant="secondary"
                icon={downloading ? Loader2 : Download}
                disabled={downloading || isFetching || busy || !overview?.planners?.length}
                onClick={handleDownloadExcel}
              >
                {downloading ? 'Downloading…' : 'Excel'}
              </Button>
            )}
            {projectId && (
              <Button
                variant="primary"
                icon={busy ? Loader2 : RefreshCw}
                disabled={busy || isFetching}
                onClick={initializePlanner}
              >
                {busy ? 'Updating…' : hasProjectPlanner ? 'Sync template' : 'Initialize planner'}
              </Button>
            )}
          </>
        }
      />
      {params.plannerId && <RecordContext type="project-planner" id={params.plannerId} />}

      {!params.plannerId && !params.projectId && (
        <Card title="Project" subtitle="Choose the project this planner belongs to.">
          <SelectInput
            value={selectedProject}
            onChange={(e) => setSelectedProject(e.target.value)}
            disabled={projectsLoading || busy}
            aria-label="Project"
            style={{ maxWidth: 420 }}
          >
            <option value="">
              {projectsLoading
                ? 'Loading projects…'
                : projectList.length
                  ? 'Select project'
                  : 'No projects found'}
            </option>
            {projectList.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </SelectInput>
        </Card>
      )}

      {error ? (
        <Card>
          <EmptyState
            icon={AlertCircle}
            title="Could Not Load the Planner"
            text="Something went wrong while loading the planner data."
            action={
              <Button variant="secondary" icon={RefreshCw} onClick={refetch}>
                Retry
              </Button>
            }
          />
        </Card>
      ) : !projectId ? (
        <Card>
          <EmptyState
            icon={MapPin}
            title="Select a Project"
            text="Pick a project above to open its planner."
          />
        </Card>
      ) : !overview ? (
        <Skeleton height={320} />
      ) : (
        <>
          <Tabs
            value={view}
            onChange={setView}
            options={views.map((name) => {
              const c = viewCounts(viewRows(overview, name));
              return { value: name, label: c.late ? `${name} · ${c.late} late` : name };
            })}
          />

          <FloorWorkbook key={projectId} overview={overview} view={view} refresh={refetch} />

          {pdfBusy && (
            <div style={OFFSCREEN_STYLE} aria-hidden>
              <PlannerDocument
                ref={pdfRef}
                overview={overview}
                view={view}
                project={projectList.find((pr) => String(pr.id) === String(projectId))}
              />
            </div>
          )}
        </>
      )}
    </Page>
  );
}

export default ProjectPlannerWorkspace;
