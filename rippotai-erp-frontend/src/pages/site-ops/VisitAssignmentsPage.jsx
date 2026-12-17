import ArchitectVisitScheduleList from '@/pages/doc-lists/ArchitectVisitScheduleList';
import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { siteVisitPath } from '@/lib/site-visit-path';
import { CalendarCheck, Download, MoreHorizontal, Plus } from 'lucide-react';
import { fmtDate } from '@/components/doc-list/doc-utils';
import '@/components/doc-list/doc-list.css';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';
import {
  useSiteProjects,
  ProjectPicker,
  rowProjectName,
  useTradeTeams,
} from './siteProjects';
import {
  useGetVisitAssignmentsQuery,
  useCreateVisitAssignmentMutation,
  useUpdateVisitAssignmentMutation,
  useDeactivateVisitAssignmentMutation,
} from '@/api/procuerment/site-ops.api';
import {
  useDownloadVisitScheduleMutation,
  useGetVisitStagesQuery,
} from '@/api/site-ops/site-ops.api';
import {
  Button, Card, EmptyState, Field, Page, PageHeader, SearchInput, SelectInput,
  StatusPill, TextInput, Toolbar, prettyStatus,
} from '@/components/inos';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
const initial = () => ({
  projectId: '',
  visitorType: 'ARCHITECT',
  stageId: '',
  scheduledDate: '',
  teamId: '',
  externalPartyName: '',
  purpose: '',
});
const types = ['ARCHITECT', 'SUPERVISOR', 'VENDOR', 'CONTRACTOR', 'CLIENT', 'OTHER'];
const message = (e) =>
  Array.isArray(e?.data?.message)
    ? e.data.message.join(', ')
    : e?.data?.message || 'Unable to save allocation';
// Without a project the page is the Architect Site Visit Schedule list.
export default function VisitAssignmentsPage() {
  const { projectId } = useParams();
  const [params] = useSearchParams();
  if (!projectId && params.get('project')) {
    return <Navigate replace to={siteVisitPath(params.get('project'))} />;
  }
  if (!projectId && !params.get('new')) return <ArchitectVisitScheduleList />;
  return <VisitAssignmentsEditor key={projectId} projectId={projectId || ''} />;
}

function VisitAssignmentsEditor({ projectId }) {
  const navigate = useNavigate();
  const [downloadSchedule, { isLoading: exportingSchedule }] = useDownloadVisitScheduleMutation();
  const { projects, nameOf } = useSiteProjects();
  const teams = useTradeTeams();
  const { data, isLoading, error } = useGetVisitAssignmentsQuery({ projectId });
  const { data: stageData, isLoading: loadingStages } = useGetVisitStagesQuery();
  const stages = Array.isArray(stageData) ? stageData : stageData?.data || [];
  const [create, { isLoading: creating }] = useCreateVisitAssignmentMutation();
  const [update, { isLoading: updating }] = useUpdateVisitAssignmentMutation();
  const [deactivate] = useDeactivateVisitAssignmentMutation();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(initial);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('active');
  const assignments = Array.isArray(data) ? data : data?.data || [];
  const rows = assignments.filter(
    (a) =>
      (status === 'all' || Boolean(a.isActive) === (status === 'active')) &&
      [
        rowProjectName(a, nameOf),
        a.stageName,
        a.purpose,
        a.externalPartyName,
        a.team?.name,
        a.visitorType,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const selected = stages.find((s) => s.id === form.stageId);
  const change = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const start = (a) => {
    setEditing(a || null);
    setForm(
      a
        ? {
            ...initial(),
            ...a,
            teamId: a.teamId ? String(a.teamId) : '',
            externalPartyName: a.externalPartyName || '',
            purpose: a.purpose || '',
          }
        : { ...initial(), projectId: projectId || '' },
    );
    setOpen(true);
  };
  const save = async (e) => {
    e.preventDefault();
    const body = {
      projectId: form.projectId,
      visitorType: form.visitorType,
      scheduledDate: form.scheduledDate,
      stageId: form.visitorType === 'ARCHITECT' ? form.stageId : undefined,
      teamId: form.teamId ? Number(form.teamId) : null,
      externalPartyName: form.externalPartyName.trim() || null,
      purpose: form.visitorType === 'ARCHITECT' ? undefined : form.purpose.trim(),
    };
    try {
      if (editing) await update({ id: editing.id, ...body }).unwrap();
      else await create(body).unwrap();
      setOpen(false);
      toast.success(editing ? 'Visit allocation updated' : 'Visit allocated');
    } catch (e) {
      toast.error(message(e));
    }
  };
  return (
    <Page>
      <PageHeader
        crumbs={[
          { label: 'Site Operations' },
          { label: 'Architect Site Visit Schedule', to: '/site-operations/visit-assignments' },
          { label: 'Visit Assignments' },
        ]}
        icon={<CalendarCheck size={22} />}
        title="Visit Assignments"
        info={projectId ? nameOf(projectId) : undefined}
        actions={
          <>
            <Button icon={Download} disabled={exportingSchedule} onClick={() => downloadSchedule(projectId || undefined)}>
              {exportingSchedule ? 'Preparing Excel…' : 'Visit Schedule (Excel)'}
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => start()}>Allocate Visit</Button>
          </>
        }
      />
      <Card flush className="dl-card">
        <div className="dl-filters">
          <Toolbar>
            <SearchInput value={search} onChange={setSearch} placeholder="Search Allocations" />
            <ProjectPicker className="dl-project" projects={projects} value={projectId} onChange={(id) => navigate(siteVisitPath(id))} />
            <SelectInput
              className="dl-sort"
              aria-label="Allocation Status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive / legacy</option>
              <option value="all">All</option>
            </SelectInput>
          </Toolbar>
        </div>
        {error ? (
          <div className="p-4" role="alert">Unable to load allocations. Please try again.</div>
        ) : isLoading ? (
          <p className="dl-loading" role="status">Loading allocations…</p>
        ) : !rows.length ? (
          <EmptyState icon={CalendarCheck} title="No Visit Allocations Found" />
        ) : (
          <div className="inos-table-wrap inos-table-wrap--stacked">
            <table className="inos-table dl-table inos-table--stacked" role="table" aria-label="Visit Assignments">
              <thead>
                <tr>
                  <th scope="col" className="dl-col-sno">S.no</th>
                  <th scope="col">Project Name</th>
                  <th scope="col">Visitor</th>
                  <th scope="col" className="dl-col-date">Date</th>
                  <th scope="col">Stage / Purpose</th>
                  <th scope="col" className="dl-col-status">Status</th>
                  <th scope="col" className="dl-col-review">Actions</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {rows.map((a, index) => {
                  const visit = a.visitLogs?.[0];
                  const canManage = a.isActive && visit?.status !== 'COMPLETED';
                  const visitor = a.externalPartyName || a.team?.name || (a.teamId ? `Team ${a.teamId}` : prettyStatus(a.visitorType));
                  return (
                    <tr key={a.id} role="row">
                      <td className="dl-col-sno tabular" data-column-label="S.No">{index + 1}</td>
                      <td className="dl-name inos-table__record font-semibold text-[var(--brand)]">
                        {rowProjectName(a, nameOf)}
                      </td>
                      <td className="dl-project-cell" data-column-label="Visitor">
                        <div className="font-medium text-[var(--text)]">{visitor}</div>
                        {visitor !== prettyStatus(a.visitorType) && (
                          <div className="text-xs">{prettyStatus(a.visitorType)}</div>
                        )}
                      </td>
                      <td className="dl-date dl-col-date" data-column-label="Date">
                        {a.scheduledDate ? fmtDate(a.scheduledDate) : 'Legacy Recurrence'}
                      </td>
                      <td className="dl-name break-words" data-column-label="Stage / Purpose">
                        {a.stageName || a.purpose || 'Requires Event Allocation'}
                        {a.visitType && <div className="text-xs text-[var(--text-2)]">{prettyStatus(a.visitType)}</div>}
                        {a.checksPurpose && (
                          <p className="mt-1 text-xs text-[var(--text-2)]">{a.checksPurpose}</p>
                        )}
                      </td>
                      <td className="dl-col-status inos-table__status" data-column-label="Status">
                        <StatusPill status={visit?.status || (a.isActive ? 'Allocated' : 'Inactive')} />
                      </td>
                      <td className="dl-col-review inos-table__actions">
                        {canManage || visit ? (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                className="inos-btn inos-btn--secondary inos-btn--sm"
                                aria-label={`Actions for ${visitor}, row ${index + 1}`}
                              >
                                <MoreHorizontal size={16} aria-hidden />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {visit || (a.isActive && a.scheduledDate) ? (
                                <DropdownMenuItem asChild>
                                  <Link to={visit
                                    ? `/site-operations/site-visits/${visit.id}`
                                    : `/site-operations/site-visits/new?assignment=${a.id}`}>
                                    {visit ? 'View Visit' : 'Record Visit'}
                                  </Link>
                                </DropdownMenuItem>
                              ) : null}
                              {canManage && (
                                <>
                                  <DropdownMenuItem disabled={!!visit} onSelect={() => start(a)}>
                                    Edit
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    className="text-destructive"
                                    onSelect={async () => {
                                      try {
                                        await deactivate(a.id).unwrap();
                                        toast.success('Allocation cancelled');
                                      } catch (e) {
                                        toast.error(message(e));
                                      }
                                    }}
                                  >
                                    Cancel Allocation
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Visit Allocation' : 'Allocate Visit'}</DialogTitle>
            <DialogDescription>
              {editing
                ? 'Project, visitor type and stage are locked. Logged events cannot be edited.'
                : 'Choose the stage the architect is coming to inspect, then allocate the visitor and date.'}
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={save}>
            <Field htmlFor="allocation-project" label="Project" required>
              <SelectInput
                id="allocation-project"
                required
                disabled={!!editing}
                value={form.projectId}
                onChange={(e) => change('projectId', e.target.value)}
              >
                <option value="">Select project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {nameOf(p.id)}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field htmlFor="allocation-type" label="Visitor Type">
              <SelectInput
                id="allocation-type"
                disabled={!!editing}
                value={form.visitorType}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    visitorType: e.target.value,
                    stageId: '',
                    purpose: '',
                  }))
                }
              >
                {types.map((t) => (
                  <option key={t} value={t}>{prettyStatus(t)}</option>
                ))}
              </SelectInput>
            </Field>
            {form.visitorType === 'ARCHITECT' ? (
              <Field htmlFor="allocation-stage" label="Visit Stage" required>
                <SelectInput
                  id="allocation-stage"
                  required
                  disabled={!!editing || loadingStages}
                  value={form.stageId || ''}
                  onChange={(e) => change('stageId', e.target.value)}
                >
                  <option value="">Select purpose / stage</option>
                  {stages.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.visit_no}. {s.stage}
                    </option>
                  ))}
                </SelectInput>
                <p className="mt-2 text-sm">{editing?.checksPurpose || selected?.checks_purpose}</p>
                <p className="text-sm text-[var(--text-2)]">
                  {editing?.visitType || selected?.visit_type}
                </p>
                {selected?.remarks && (
                  <p className="text-sm text-[var(--text-2)]">{selected.remarks}</p>
                )}
              </Field>
            ) : (
              <Field htmlFor="allocation-purpose" label="Purpose" required>
                <TextInput
                  id="allocation-purpose"
                  required
                  maxLength={250}
                  value={form.purpose}
                  onChange={(e) => change('purpose', e.target.value)}
                />
              </Field>
            )}
            <Field htmlFor="allocation-date" label="Scheduled Date" required>
              <TextInput
                id="allocation-date"
                type="date"
                required
                value={form.scheduledDate || ''}
                onChange={(e) => change('scheduledDate', e.target.value)}
              />
            </Field>
            <Field htmlFor="allocation-team" label="Allocated Team">
              <SelectInput
                id="allocation-team"
                value={form.teamId}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    teamId: e.target.value,
                    externalPartyName: '',
                  }))
                }
              >
                <option value="">Named visitor instead</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </SelectInput>
            </Field>
            {!form.teamId && (
              <Field htmlFor="allocation-visitor" label="Allocated Visitor Name" required>
                <TextInput
                  id="allocation-visitor"
                  required
                  maxLength={150}
                  value={form.externalPartyName}
                  onChange={(e) => change('externalPartyName', e.target.value)}
                />
              </Field>
            )}
            <Button type="submit" variant="primary" disabled={creating || updating || loadingStages}>
              {creating || updating ? 'Saving…' : 'Save Allocation'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </Page>
  );
}
