import RecordContext from '@/components/record-context/RecordContext';
import { useHeaderPresence, usePageTitle } from '@/components/shell/page-title';
import './quality-workspace.css';
import { Fragment, useState, useMemo } from 'react';
import DeleteChecklist from './DeleteChecklist';
import {
  PrintBlankChecklist,
  PrintChecklistButton,
  PrintTemplateButton,
} from '@/components/site-ops/ChecklistPrint';
import { ArrowLeft, ClipboardCheck, Download, Plus, Save } from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  Field,
  Page,
  SelectInput,
  StatusPill,
  TextArea,
  TextInput,
} from '@/components/inos';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useGetProjectsQuery } from '../../api/projects/project.api';
import {
  useGetProjectQualityChecksQuery,
  useUpsertQualityCheckMutation,
  useGetQualityChecklistTemplatesQuery,
  useGetQualityChecklistTemplateQuery,
  useCreateQualityChecklistFromTemplateMutation,
  useCreateQualityChecklistMutation,
  useGetQualityChecklistsByProjectQuery,
  useGetQualityChecklistByIdQuery,
  useUpdateQualityChecklistItemMutation,
  useAddQualityChecklistItemMutation,
  useCompleteQualityChecklistMutation,
  useLazyExportQualityChecklistJsonQuery,
  useLazyExportProjectQualityWorkbookJsonQuery,
} from '../../api/site-ops/site-ops.api';

const PHASES = [
  ['BEFORE_EXECUTION', 'Before Execution'],
  ['DURING_EXECUTION', 'During Execution'],
  ['AFTER_EXECUTION', 'After Execution'],
];
const STATUSES = {
  NOT_STARTED: 'Not started',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
  ACCEPTED: 'Accepted',
  REJECTED: 'Rejected',
  DEFERRED: 'Deferred',
};
const OVERVIEW_STATUSES = ['Pending', 'Passed', 'Failed', 'N/A'];

const message = (error) => String(error?.data?.message || error?.error || 'Request failed');
const array = (response) =>
  Array.isArray(response)
    ? response
    : Array.isArray(response?.data)
      ? response.data
      : response?.data?.data || [];

/** Map API status (PASSED, Failed, etc.) to the option labels used in the UI */
function normalizeOverviewStatus(status) {
  if (status == null || status === '') return 'Pending';
  const key = String(status).trim().toUpperCase().replace(/\s+/g, ' ');
  if (key === 'N/A' || key === 'NA' || key === 'NOT APPLICABLE') return 'N/A';
  if (key === 'PASSED' || key === 'PASS') return 'Passed';
  if (key === 'FAILED' || key === 'FAIL') return 'Failed';
  if (key === 'PENDING') return 'Pending';
  if (OVERVIEW_STATUSES.includes(status)) return status;
  return 'Pending';
}

function dateInput(value) {
  if (!value) return '';
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export default function QualityChecksPage() {
  usePageTitle('Quality checklist workspace');
  useHeaderPresence(true);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const projectId = params.get('projectId') || '';
  const checklistId = params.get('checklistId') || '';

  const { data: response, isLoading, error, refetch } = useGetProjectsQuery({ includeArchived: false });
  const projects = array(response);
  const project = projects.find((project) => project.id === projectId);
  return (
    <Page className="qc-workspace">
      <header className="qc-top">
        <button type="button" onClick={() => navigate('/site-operations/checklists')}>
          <ArrowLeft size={16} /> Checklists
        </button>
        <span className="qc-divider" aria-hidden>
          /
        </span>
        <span className="qc-context">Quality Workspace</span>
        <label className="qc-picker">
          <span>Project</span>
          <SelectInput
            id="quality-project"
            className="w-full"
            value={projectId}
            disabled={isLoading}
            onChange={(event) => {
              const next = new URLSearchParams(params);
              next.delete('checklistId');
              next.delete('view');
              if (event.target.value) next.set('projectId', event.target.value);
              else next.delete('projectId');
              setParams(next);
            }}
          >
            <option value="">{isLoading ? 'Loading projects…' : 'Select a Project'}</option>
            {projectId && !project && <option value={projectId}>{projectId}</option>}
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name || project.project_name}
              </option>
            ))}
          </SelectInput>
        </label>
        {error && <Button onClick={refetch}>Retry Loading Projects</Button>}
      </header>
      {projectId ? (
        <QualityProject
          key={projectId}
          projectId={projectId}
          projectName={project?.name || project?.project_name || 'Project'}
          activeId={checklistId}
          setActiveId={(id) => {
            const next = new URLSearchParams(params);
            next.delete('view');
            if (id) next.set('checklistId', id);
            else next.delete('checklistId');
            setParams(next);
          }}
        />
      ) : (
        <Card>
          <EmptyState
            icon={ClipboardCheck}
            title="Select a Project"
            text="Choose a project to create and inspect its quality checklists."
          />
        </Card>
      )}
    </Page>
  );
}

function QualityProject({ projectId, projectName, activeId, setActiveId }) {
  const [showOverview, setShowOverview] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [page, setPage] = useState(1);
  const {
    currentData: overview = [],
    isLoading: overviewLoading,
    error: overviewError,
    refetch: refreshOverview,
  } = useGetProjectQualityChecksQuery({ project_id: projectId });
  const { data: templates = [], error: templateError } = useGetQualityChecklistTemplatesQuery();
  const {
    currentData: list,
    isFetching,
    error,
    refetch,
  } = useGetQualityChecklistsByProjectQuery({ projectId, page, limit: 12 });
  const [exportJson, { isFetching: exporting }] = useLazyExportProjectQualityWorkbookJsonQuery();
  return (
    <>
      <div className="qc-tools">
        {activeId ? (
          <button className="qc-back" onClick={() => setActiveId('')}>
            <ArrowLeft size={15} /> Project Checklists
          </button>
        ) : (
          <div>
            <span className="qc-eyebrow">Quality Control</span>
            <h1>{projectName}</h1>
          </div>
        )}
        <details className="qc-project-actions" open={activeId ? undefined : true}>
          <summary>Project Tools</summary>
          <div className="qc-actions">
            <PrintBlankChecklist templates={templates} />
            <Button
              icon={Download}
              disabled={exporting}
              onClick={async () => {
                try {
                  const data = await exportJson(projectId, false).unwrap();
                  const { downloadQualityWorkbook } = await import('./qualityChecklistExcel');
                  await downloadQualityWorkbook(data, { project: projectName, document: 'Quality Checks' });
                } catch (error) {
                  toast.error(message(error));
                }
              }}
            >
              {exporting ? 'Preparing Excel…' : 'Download Project Excel'}
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => setShowCreate(true)}>
              New Checklist
            </Button>
          </div>
        </details>
      </div>
      {showCreate && (
        <CreateChecklist
          projectId={projectId}
          templates={templates}
          templateError={templateError}
          onClose={() => setShowCreate(false)}
          onCreated={(id) => {
            setActiveId(id);
            setShowCreate(false);
          }}
        />
      )}
      {activeId ? (
        <ChecklistDetail
          key={activeId}
          id={activeId}
          projectId={projectId}
          projectName={projectName}
          onBack={() => setActiveId('')}
        />
      ) : (
        <>
          <div className="qc-tabs" role="group" aria-label="Project Views">
            <button aria-pressed={!showOverview} onClick={() => setShowOverview(false)}>
              Checklists
            </button>
            <button aria-pressed={showOverview} onClick={() => setShowOverview(true)}>
              Work-Head Overview
            </button>
          </div>
          <div hidden={!showOverview}>
            <OverviewTable
              overview={overview}
              overviewLoading={overviewLoading}
              overviewError={overviewError}
              refreshOverview={refreshOverview}
              projectId={projectId}
            />
          </div>
          <div hidden={showOverview}>
            <Card flush className="bc-card">
              {error ? (
                <Button className="m-4" onClick={refetch}>
                  Could not load checklists. Retry
                </Button>
              ) : isFetching ? (
                <p className="p-4" role="status">
                  Loading checklists…
                </p>
              ) : !list?.data?.length ? (
                <EmptyState
                  icon={ClipboardCheck}
                  title="No Checklists Yet"
                  text="Create a checklist to start inspecting this project."
                />
              ) : (
                <div className="inos-table-wrap">
                  <table className="inos-table">
                    <thead>
                      <tr>
                        <th>Checklist</th>
                        <th>Status</th>
                        <th>Checkpoints</th>
                        <th>Inspected</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.data.map((checklist) => (
                        <tr key={checklist.id}>
                          <td>
                            <span className="font-semibold">{checklist.checklist_name}</span>
                            {checklist.description && (
                              <p className="mt-1 whitespace-normal text-[var(--text-2)]">
                                {checklist.description}
                              </p>
                            )}
                          </td>
                          <td>
                            <StatusPill status={checklist.status} />
                          </td>
                          <td>{checklist.checklist_items?.length || 0}</td>
                          <td>
                            <InspectionProgress value={checklist.completion_percentage} compact />
                          </td>
                          <td>
                            <Button
                              size="sm"
                              aria-label={`Open ${checklist.checklist_name}`}
                              onClick={() => setActiveId(checklist.id)}
                            >
                              Open
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {list?.totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--line)] p-4">
                  <Button disabled={page === 1} onClick={() => setPage(page - 1)}>
                    Previous
                  </Button>
                  <span>
                    Page {page} of {list.totalPages}
                  </span>
                  <Button disabled={page >= list.totalPages} onClick={() => setPage(page + 1)}>
                    Next
                  </Button>
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </>
  );
}

function OverviewTable({ overview, overviewLoading, overviewError, refreshOverview, projectId }) {
  const heads = useMemo(
    () =>
      overview
        .filter((head) => head.work_head)
        .sort((a, b) => a.template_serial_number - b.template_serial_number),
    [overview],
  );

  const [drafts, setDrafts] = useState({});
  const [save, { isLoading }] = useUpsertQualityCheckMutation();

  const dirtyIds = useMemo(() => {
    return heads
      .filter((head) => {
        const d = drafts[head.item_id];
        if (!d) return false;
        const serverStatus = normalizeOverviewStatus(head.status);
        const serverRemarks = head.remarks ?? '';
        return d.status !== serverStatus || d.remarks !== serverRemarks;
      })
      .map((head) => head.item_id);
  }, [heads, drafts]);

  const updateDraft = (itemId, draft, field, value) => {
    setDrafts((prev) => ({
      ...prev,
      [itemId]: { ...draft, [field]: value },
    }));
  };

  const saveAll = async () => {
    if (!dirtyIds.length) return;
    try {
      await Promise.all(
        dirtyIds.map((itemId) =>
          save({
            project_id: projectId,
            item_id: itemId,
            status: drafts[itemId].status,
            remarks: drafts[itemId].remarks,
          }).unwrap(),
        ),
      );
      toast.success(
        dirtyIds.length === 1 ? 'Work-head result saved' : `${dirtyIds.length} work-head results saved`,
      );
      await refreshOverview();
      setDrafts((current) =>
        Object.fromEntries(Object.entries(current).filter(([key, value]) => value !== drafts[key])),
      );
    } catch (error) {
      toast.error(message(error));
    }
  };

  return (
    <Card title="Work-Head Overview" subtitle="Record each work head’s overall status and remarks." flush>
      {overviewLoading ? (
        <p className="p-4">Loading work heads…</p>
      ) : overviewError ? (
        <Button className="m-4" onClick={refreshOverview}>
          Could not load work heads. Retry
        </Button>
      ) : (
        <>
          <div className="inos-table-wrap">
            <table className="inos-table">
              <thead>
                <tr>
                  <th>S. no.</th>
                  <th>Heads</th>
                  <th>Status</th>
                  <th>Remarks</th>
                </tr>
              </thead>
              <tbody>
                {heads.map((head) => {
                  const draft = drafts[head.item_id] || {
                    status: normalizeOverviewStatus(head.status),
                    remarks: head.remarks ?? '',
                  };
                  return (
                    <tr key={head.item_id}>
                      <td>{head.template_serial_number}</td>
                      <td className="font-medium">{head.name}</td>
                      <td>
                        <SelectInput
                          aria-label={`Status for ${head.name}`}
                          value={draft.status}
                          onChange={(event) => updateDraft(head.item_id, draft, 'status', event.target.value)}
                        >
                          {OVERVIEW_STATUSES.map((value) => (
                            <option key={value} value={value}>
                              {value}
                            </option>
                          ))}
                        </SelectInput>
                      </td>
                      <td>
                        <TextArea
                          aria-label={`Remarks for ${head.name}`}
                          className="w-full min-w-48"
                          rows={2}
                          value={draft.remarks}
                          onChange={(event) =>
                            updateDraft(head.item_id, draft, 'remarks', event.target.value)
                          }
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!heads.length && (
              <p className="p-4 text-[var(--text-2)]">
                Template work heads are not available. Apply the quality template migration.
              </p>
            )}
          </div>
          {heads.length > 0 && (
            <div className="flex justify-end border-t border-[var(--line)] p-4">
              <Button
                variant="primary"
                icon={Save}
                disabled={isLoading || dirtyIds.length === 0}
                onClick={saveAll}
              >
                {isLoading ? 'Saving…' : dirtyIds.length ? `Save all (${dirtyIds.length})` : 'Save all'}
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

function CreateChecklist({ projectId, templates, templateError, onClose, onCreated }) {
  const [workHead, setWorkHead] = useState('');
  const [description, setDescription] = useState('');
  const [name, setName] = useState('');
  const [createTemplate, templateState] = useCreateQualityChecklistFromTemplateMutation();
  const [createCustom, customState] = useCreateQualityChecklistMutation();
  const selected = templates.find((template) => template.work_head === workHead);
  const { currentData: preview, isFetching } = useGetQualityChecklistTemplateQuery(workHead, {
    skip: !selected?.has_template,
  });
  const busy = templateState.isLoading || customState.isLoading;
  return (
    <Card
      title="Create Project Checklist"
      actions={
        <Button disabled={busy} onClick={onClose}>
          Cancel
        </Button>
      }
    >
      {templateError && (
        <p role="alert" className="text-red-600">
          Could not load templates. Check that the template migration has been applied.
        </p>
      )}
      <form
        className="space-y-3"
        onSubmit={async (event) => {
          event.preventDefault();
          try {
            const body = { project_id: projectId, description };
            const checklist = selected?.has_template
              ? await createTemplate({ ...body, work_head: workHead }).unwrap()
              : await createCustom({
                  ...body,
                  ...(workHead ? { work_head: workHead } : {}),
                  checklist_name: name.trim() || selected?.label,
                }).unwrap();
            toast.success('Checklist created');
            onCreated(checklist.id);
          } catch (error) {
            toast.error(message(error));
          }
        }}
      >
        <Field label="Work Head" htmlFor="quality-work-head">
          <SelectInput
            id="quality-work-head"
            value={workHead}
            onChange={(event) => setWorkHead(event.target.value)}
            disabled={busy}
          >
            <option value="">Custom checklist</option>
            {templates.map((template) => (
              <option key={template.work_head} value={template.work_head}>
                {template.label} ({template.checkpoint_count} checkpoints)
              </option>
            ))}
          </SelectInput>
        </Field>
        {!selected?.has_template && (
          <>
            <p className="text-sm text-[var(--text-2)]">
              {selected
                ? 'The supplied workbook has no detailed sheet for this head. Add your own checkpoints after creating it.'
                : 'Add project-specific checkpoints after creating this checklist.'}
            </p>
            <Field label="Checklist Name" htmlFor="quality-checklist-name">
              <TextInput
                id="quality-checklist-name"
                maxLength={255}
                value={name}
                placeholder={selected?.label || 'Checklist Name'}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
          </>
        )}
        <Field label="Description / Location" htmlFor="quality-checklist-description">
          <TextArea
            id="quality-checklist-description"
            rows={2}
            maxLength={2000}
            value={description}
            placeholder="e.g. First-floor bathroom"
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        {isFetching && <p>Loading template preview…</p>}
        {preview && (
          <details>
            <summary className="cursor-pointer text-sm">
              Preview {preview.checkpoint_count} checkpoints
            </summary>
            <ol className="mt-2 space-y-1 text-sm max-h-64 overflow-auto">
              {preview.checkpoints.map((item) => (
                <li key={`${item.phase}:${item.serial_number}`}>
                  {item.serial_number}. {item.checkpoint_name}
                </li>
              ))}
            </ol>
          </details>
        )}
        <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--line)] pt-4">
          {selected?.has_template && <PrintTemplateButton workHead={workHead} />}
          <Button type="submit" variant="primary" icon={Plus} disabled={busy || (!selected && !name.trim())}>
            {busy ? 'Creating…' : selected?.has_template ? 'Create from template' : 'Create checklist'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function InspectionProgress({ value, compact = false }) {
  const percent = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  return (
    <div className={compact ? 'qc-progress qc-progress--compact' : 'qc-progress'}>
      {!compact && <span className="qc-eyebrow">Inspected</span>}
      <strong>{percent}%</strong>
      <progress aria-label="Inspected" max="100" value={percent} />
    </div>
  );
}

function ChecklistDetail({ id, projectId, projectName, onBack }) {
  const { currentData: checklist, isLoading, error, refetch } = useGetQualityChecklistByIdQuery(id);
  const [complete, completeState] = useCompleteQualityChecklistMutation();
  const [exportJson, exportState] = useLazyExportQualityChecklistJsonQuery();
  const [showAdd, setShowAdd] = useState(false);
  const [updateItem] = useUpdateQualityChecklistItemMutation();
  const [savingItems, setSavingItems] = useState(false);

  const items = useMemo(() => checklist?.checklist_items || [], [checklist]);
  const [drafts, setDrafts] = useState({});
  const [phaseFilter, setPhaseFilter] = useState('');
  const [query, setQuery] = useState('');
  const [openIds, setOpenIds] = useState(() => new Set());

  const dirtyIds = useMemo(() => {
    return items
      .filter((item) => {
        const d = drafts[item.id];
        if (!d) return false;
        const initialAcceptance = item.is_accepted === true ? 'yes' : item.is_accepted === false ? 'no' : '';
        return (
          d.accepted !== initialAcceptance ||
          d.status !== item.status ||
          d.remarks !== (item.remarks || '') ||
          d.date !== dateInput(item.inspection_date)
        );
      })
      .map((item) => item.id);
  }, [items, drafts]);

  const updateDraft = (itemId, draft, patch) => {
    setDrafts((prev) => ({
      ...prev,
      [itemId]: { ...draft, ...patch },
    }));
  };

  const saveAll = async () => {
    if (!dirtyIds.length || savingItems) return;
    setSavingItems(true);
    try {
      await Promise.all(
        dirtyIds.map((itemId) => {
          const d = drafts[itemId];
          return updateItem({
            id: itemId,
            status: d.status,
            is_accepted: d.accepted === 'yes' ? true : d.accepted === 'no' ? false : null,
            remarks: d.remarks,
            inspection_date: d.date ? new Date(`${d.date}T00:00:00`).toISOString() : null,
          }).unwrap();
        }),
      );
      toast.success(dirtyIds.length === 1 ? 'Checkpoint saved' : `${dirtyIds.length} checkpoints saved`);
      await refetch();
      setDrafts((current) =>
        Object.fromEntries(Object.entries(current).filter(([key, value]) => value !== drafts[key])),
      );
    } catch (error) {
      toast.error(message(error));
    } finally {
      setSavingItems(false);
    }
  };

  if (isLoading)
    return (
      <Card>
        <p role="status">Loading checklist…</p>
      </Card>
    );
  if (error || !checklist)
    return (
      <Card title="Could Not Load Checklist">
        <div className="flex flex-wrap gap-2">
          <Button icon={ArrowLeft} onClick={onBack}>
            Project Checklists
          </Button>
          <Button onClick={refetch}>Retry</Button>
        </div>
      </Card>
    );
  if (checklist.project_id !== projectId)
    return (
      <Card>
        <p role="alert">This checklist belongs to a different project.</p>
        <Button className="mt-3" icon={ArrowLeft} onClick={onBack}>
          Back to Project
        </Button>
      </Card>
    );

  const accepted = items.filter((item) => item.is_accepted === true).length;
  const rejected = items.filter((item) => item.is_accepted === false).length;
  const search = query.trim().toLowerCase();
  const visible = items.filter(
    (item) =>
      (!phaseFilter || item.phase === phaseFilter) &&
      [item.serial_number, item.checkpoint_name, item.remarks].join(' ').toLowerCase().includes(search),
  );
  const dirty = new Set(dirtyIds);
  const tickedCount = items.filter((item) => {
    const d = drafts[item.id];
    const accepted = d ? d.accepted : item.is_accepted === true ? 'yes' : item.is_accepted === false ? 'no' : '';
    return accepted === 'yes';
  }).length;
  const pct = items.length ? Math.round((100 * tickedCount) / items.length) : 0;

  const toggleOpen = (itemId) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };

  const toggleTick = (item, draft) => {
    const next = draft.accepted === 'yes' ? '' : 'yes';
    updateDraft(item.id, draft, {
      accepted: next,
      status: next === 'yes' ? 'ACCEPTED' : next === 'no' ? 'REJECTED' : 'NOT_STARTED',
      date: draft.date || dateInput(new Date().toISOString()),
    });
  };

  return (
    <div className="qc-field">
      {/* Progress */}
      <div className="qc-field-summary">
        <b className="qc-field-pct">{pct}%</b>
        <span className="qc-field-counts">
          {tickedCount} of {items.length} ticked
          {dirtyIds.length ? ` · ${dirtyIds.length} unsaved` : ''}
        </span>
      </div>
      <div className="qc-field-track" aria-hidden>
        <i style={{ width: `${pct}%` }} />
      </div>

      {/* Title row */}
      <div className="qc-field-title-row">
        <div>
          <div className="qc-field-eyebrow">
            Quality checklist
            <StatusPill status={checklist.status} />
          </div>
          <h1 className="qc-field-h1">{checklist.checklist_name}</h1>
          {checklist.description ? <p className="qc-field-desc">{checklist.description}</p> : null}
        </div>
        <div className="qc-field-title-actions">
          <PrintChecklistButton checklist={checklist} projectName={projectName} />
          <button
            type="button"
            className="qc-field-btn"
            aria-expanded={showAdd}
            onClick={() => setShowAdd(!showAdd)}
          >
            <Plus size={15} /> Add checkpoint
          </button>
          <button
            type="button"
            className="qc-field-btn"
            disabled={exportState.isFetching}
            onClick={async () => {
              try {
                const data = await exportJson(id, false).unwrap();
                const { downloadQualityWorkbook } = await import('./qualityChecklistExcel');
                await downloadQualityWorkbook(data, {
                  project: projectName,
                  document: checklist.checklist_name,
                });
                toast.success('Excel ready');
              } catch (error) {
                toast.error(message(error));
              }
            }}
          >
            <Download size={15} /> {exportState.isFetching ? 'Preparing…' : 'Excel'}
          </button>
          <button
            type="button"
            className="qc-field-btn qc-field-btn--primary"
            disabled={
              dirtyIds.length > 0 ||
              savingItems ||
              completeState.isLoading ||
              checklist.status === 'PASSED'
            }
            onClick={async () => {
              try {
                await complete(id).unwrap();
                toast.success('Checklist passed');
              } catch (error) {
                toast.error(message(error));
              }
            }}
          >
            Mark passed
          </button>
          <DeleteChecklist checklist={checklist} onDeleted={onBack} />
        </div>
      </div>

      <RecordContext type="checklist" id={id} />

      {showAdd && (
        <AddCheckpoint
          checklistId={id}
          initialPhase={phaseFilter || PHASES[0][0]}
          onAdded={(phase) => {
            setQuery('');
            if (phaseFilter) setPhaseFilter(phase);
          }}
          nextSerial={Math.max(0, ...items.map((item) => item.serial_number)) + 1}
          onClose={() => setShowAdd(false)}
        />
      )}

      {/* Phase chips */}
      <div className="qc-field-phases" role="group" aria-label="Execution phase">
        <button
          type="button"
          className="qc-chip"
          aria-pressed={!phaseFilter}
          onClick={() => setPhaseFilter('')}
        >
          All · {items.length}
        </button>
        {PHASES.map(([phase, label]) => {
          const n = items.filter((item) => item.phase === phase);
          const t = n.filter((item) => {
            const d = drafts[item.id];
            const a = d ? d.accepted : item.is_accepted === true ? 'yes' : item.is_accepted === false ? 'no' : '';
            return a === 'yes';
          }).length;
          return (
            <button
              key={phase}
              type="button"
              className="qc-chip"
              aria-pressed={phaseFilter === phase}
              onClick={() => setPhaseFilter(phase)}
            >
              {label} · {t}/{n.length}
            </button>
          );
        })}
        <input
          type="search"
          className="qc-field-search"
          aria-label="Search checkpoints"
          placeholder="Search checkpoints"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      {/* Checkpoint cards */}
      <div className="qc-field-list">
        {!visible.length ? (
          <div className="qc-field-empty">
            {search
              ? 'No matching checkpoints. Try a different search.'
              : 'No checkpoints in this phase. Tap Add checkpoint.'}
          </div>
        ) : (
          visible
            .slice()
            .sort((a, b) => a.serial_number - b.serial_number)
            .map((item) => {
              const draft = drafts[item.id] || {
                accepted:
                  item.is_accepted === true ? 'yes' : item.is_accepted === false ? 'no' : '',
                status: item.status,
                remarks: item.remarks || '',
                date: dateInput(item.inspection_date),
              };
              const ticked = draft.accepted === 'yes';
              const isOpen = openIds.has(item.id);
              const phaseLabel = (PHASES.find(([p]) => p === item.phase) || [, item.phase])[1];
              return (
                <article
                  key={item.id}
                  className={`qc-cp${ticked ? ' is-done' : ''}${dirty.has(item.id) ? ' is-dirty' : ''}`}
                >
                  <div className="qc-cp-row">
                    <button
                      type="button"
                      className="qc-tick"
                      aria-pressed={ticked}
                      aria-label={`${ticked ? 'Unmark' : 'Mark as passed'}: ${item.checkpoint_name}`}
                      onClick={() => toggleTick(item, draft)}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden>
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </svg>
                    </button>
                    <div className="qc-cp-name">
                      <div className="qc-cp-title">
                        <span className="qc-cp-sn">{item.serial_number}.</span> {item.checkpoint_name}
                      </div>
                      <small>
                        {phaseLabel}
                        {draft.date ? ` · Inspected ${draft.date}` : ''}
                        {draft.accepted === 'no' ? ' · Rejected' : ''}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="qc-plus"
                      aria-expanded={isOpen}
                      aria-label={isOpen ? 'Hide details' : 'Add observation and remarks'}
                      onClick={() => toggleOpen(item.id)}
                    >
                      +
                    </button>
                  </div>

                  {isOpen ? (
                    <div className="qc-cp-more">
                      <div>
                        <label htmlFor={`qc-status-${item.id}`}>Status</label>
                        <select
                          id={`qc-status-${item.id}`}
                          value={draft.status || 'NOT_STARTED'}
                          onChange={(event) => {
                            const next = event.target.value;
                            const patch = { status: next };
                            if (next !== 'COMPLETED') {
                              patch.accepted =
                                next === 'ACCEPTED' ? 'yes' : next === 'REJECTED' ? 'no' : '';
                            }
                            updateDraft(item.id, draft, patch);
                          }}
                        >
                          {Object.entries(STATUSES).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor={`qc-accept-${item.id}`}>Acceptance</label>
                        <select
                          id={`qc-accept-${item.id}`}
                          value={draft.accepted}
                          onChange={(event) => {
                            const next = event.target.value;
                            updateDraft(item.id, draft, {
                              accepted: next,
                              status:
                                next === 'yes'
                                  ? 'ACCEPTED'
                                  : next === 'no'
                                    ? 'REJECTED'
                                    : 'NOT_STARTED',
                            });
                          }}
                        >
                          <option value="">Pending</option>
                          <option value="yes">Accepted</option>
                          <option value="no">Rejected</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor={`qc-date-${item.id}`}>Inspection date</label>
                        <input
                          id={`qc-date-${item.id}`}
                          type="date"
                          value={draft.date}
                          onChange={(event) =>
                            updateDraft(item.id, draft, { date: event.target.value })
                          }
                        />
                      </div>
                      <div className="qc-cp-more-full">
                        <label htmlFor={`qc-rem-${item.id}`}>Observation / remarks</label>
                        <textarea
                          id={`qc-rem-${item.id}`}
                          rows={3}
                          maxLength={2000}
                          placeholder="What did you see? Action taken…"
                          value={draft.remarks}
                          onChange={(event) =>
                            updateDraft(item.id, draft, { remarks: event.target.value })
                          }
                        />
                      </div>
                    </div>
                  ) : null}
                </article>
              );
            })
        )}
      </div>

      {/* Fixed bottom bar */}
      <div className="qc-field-bar">
        <div className="qc-field-bar-info">
          <b>{tickedCount}</b> ticked · <b>{items.length - tickedCount}</b> to go
          {dirtyIds.length ? (
            <>
              {' '}
              · <b>{dirtyIds.length}</b> unsaved
            </>
          ) : null}
        </div>
        <button
          type="button"
          className="qc-field-bar-btn"
          disabled={savingItems || !dirtyIds.length}
          onClick={saveAll}
        >
          {savingItems ? 'Saving…' : dirtyIds.length ? `Save (${dirtyIds.length})` : 'Saved'}
        </button>
      </div>

    </div>
  );
}

function AddCheckpoint({ checklistId, initialPhase, nextSerial, onClose, onAdded }) {
  const [name, setName] = useState('');
  const [phase, setPhase] = useState(initialPhase);
  const [add, { isLoading }] = useAddQualityChecklistItemMutation();
  return (
    <Card title="Add Checkpoint">
      <form
        className="inos-form-grid"
        onSubmit={async (event) => {
          event.preventDefault();
          try {
            await add({
              checklistId,
              serial_number: nextSerial,
              checkpoint_name: name.trim(),
              phase,
            }).unwrap();
            onClose();
            onAdded(phase);
            toast.success('Checkpoint added');
          } catch (error) {
            toast.error(message(error));
          }
        }}
      >
        <Field label="Checkpoint" htmlFor="quality-new-checkpoint">
          <TextInput
            id="quality-new-checkpoint"
            maxLength={255}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="Phase" htmlFor="quality-new-phase">
          <SelectInput
            id="quality-new-phase"
            value={phase}
            onChange={(event) => setPhase(event.target.value)}
          >
            {PHASES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectInput>
        </Field>
        <div className="span-full flex flex-wrap justify-end gap-2 border-t border-[var(--line)] pt-4">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" icon={Plus} disabled={isLoading || !name.trim()}>
            {isLoading ? 'Adding…' : 'Add'}
          </Button>
        </div>
      </form>
    </Card>
  );
}
