import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, Columns3, List, ListPlus } from 'lucide-react';
import { toast } from 'sonner';
import {
  Button,
  Card,
  EmptyState,
  Page,
  PageHeader,
  SearchInput,
  Segmented,
  SelectInput,
  Toolbar,
  ToolbarSpacer,
} from '@/components/inos';
import { useAccess } from '@/hooks/use-permission';
import { agendaSources, canUseAgendaPath } from '@/lib/permissions';
import { canOpenFrontendRoute } from '@/lib/frontend-route-access';
import {
  useGetWsCalendarFeedQuery,
  useGetWsMyTasksQuery,
  useGetWsTasksQuery,
  useUpdateWsTaskMutation,
} from '@/api/workspace/workspace.api';
import { EventModal, ItemModal } from './CalendarView';
import { ArchitectVisits, AgendaBoard, AgendaCalendar, AgendaList } from './AgendaViews';
import { agendaItems, calendarDays, dateKey, moveCalendar, sources } from './agenda-data';
import { Loading } from './shared';
import './agenda.css';

const refresh = { refetchOnMountOrArgChange: true, refetchOnFocus: true, refetchOnReconnect: true };
const modes = [
  { value: 'month', label: 'Month' },
  { value: 'week', label: 'Week' },
  { value: 'day', label: 'Day' },
  { value: 'schedule', label: 'Schedule' },
];
const views = [
  { value: 'board', label: 'Board', icon: CalendarDays },
  { value: 'list', label: 'List', icon: List },
  { value: 'kanban', label: 'Kanban', icon: Columns3 },
];

export default function AgendaPage({ board = false, visits = false }) {
  const allDates = board || visits;
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const { user, can } = useAccess();
  const access = agendaSources(user);
  const mine = params.get('scope') === 'mine';
  const mode = modes.find((option) => option.value === params.get('mode'))?.value || 'month';
  const [today, setToday] = useState(() => dateKey(new Date()));
  useEffect(() => {
    const interval = setInterval(() => setToday(dateKey(new Date())), 60000);
    return () => clearInterval(interval);
  }, []);
  const cursor = dateKey(params.get('date')) || today;
  const days = useMemo(() => calendarDays(cursor, mode), [cursor, mode]);
  const [search, setSearch] = useState('');
  const [event, setEvent] = useState(null);
  const [viewing, setViewing] = useState(null);
  const project = params.get('project') || '';
  const hidden = new Set(params.getAll('hide'));
  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (key === 'date') next.delete('miniMonth');
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };
  const tasksAllowed = access.tasks && canOpenFrontendRoute(user, mine ? '/tasks/mine' : '/tasks/all');
  const calendarAllowed =
    access.calendar && canOpenFrontendRoute(user, mine ? '/calendar/mine' : '/calendar/team');
  const all = useGetWsTasksQuery({}, { ...refresh, skip: !tasksAllowed || mine, pollingInterval: 30000 });
  const personal = useGetWsMyTasksQuery(undefined, {
    ...refresh,
    skip: !tasksAllowed || !mine,
    pollingInterval: 30000,
  });
  const tasks = mine ? personal : all;
  // The board spans the full calendar, while month/week only fetch the visible range.
  const events = useGetWsCalendarFeedQuery(
    {
      agenda: allDates ? 'board' : 'calendar',
      from: allDates ? undefined : new Date(days[0] + 'T00:00:00').toISOString(),
      to: allDates ? undefined : new Date(days.at(-1) + 'T23:59:59.999').toISOString(),
      mine,
    },
    { ...refresh, skip: !calendarAllowed, pollingInterval: board ? 120000 : 30000 },
  );
  const [update, updating] = useUpdateWsTaskMutation();
  const records = useMemo(
    () =>
      agendaItems(
        tasksAllowed ? tasks.currentData || [] : [],
        calendarAllowed ? events.currentData?.items || [] : [],
      ),
    [tasksAllowed, tasks.currentData, calendarAllowed, events.currentData],
  );
  const projects = new Map();
  const counts = {};
  const query = search.trim().toLowerCase();
  const items = records.filter((item) => {
    if (visits && !item.is_architect_site_visit) return false;
    if (item.project_id && item.project_name) projects.set(item.project_id, item.project_name);
    if (project && item.project_id !== project) return false;
    if (
      query &&
      ![
        item.title,
        item.assignee_name,
        item.project_name,
        item.description,
        item.location,
        ...(item.attendees || []),
      ]
        .join(' ')
        .toLowerCase()
        .includes(query)
    )
      return false;
    if (!allDates && item.day && (item.day < days[0] || item.day > days.at(-1))) return false;
    counts[item.source] = (counts[item.source] || 0) + 1;
    return !hidden.has(item.source);
  });

  const taskPath = (item) => '/agenda/tasks/' + item.id;
  const canMove = (item) =>
    item.source === 'task' &&
    can('tasks', 'update') &&
    canUseAgendaPath(user, taskPath(item) + '/edit') &&
    !updating.isLoading;
  const move = async (item, day) => {
    if (!canMove(item) || item.day === day) return;
    if (day && item.start_date && day < dateKey(item.start_date)) {
      toast.error('Choose a due date on or after the task start date.');
      return;
    }
    try {
      await update({
        id: item.id,
        due_date: day ? new Date(day + 'T18:00:00').toISOString() : null,
      }).unwrap();
      toast.success(day ? 'Task rescheduled' : 'Due date removed');
    } catch (error) {
      toast.error(error?.data?.message || 'Could not reschedule task');
    }
  };
  const open = (item) => {
    if (item.source !== 'task') return setViewing(item);
    if (canUseAgendaPath(user, taskPath(item))) nav(taskPath(item));
    else toast.error('You do not have access to this task.');
  };
  const createEvent =
    calendarAllowed && can('calendar-events', 'create')
      ? (day) =>
          setEvent({
            kind: visits ? 'site_visit' : undefined,
            is_architect_site_visit: visits,
            date: new Date(day + 'T11:00:00'),
            project_id: project || null,
          })
      : null;
  const createTask = tasksAllowed && can('tasks', 'create') && canUseAgendaPath(user, '/agenda/tasks/new');
  const openNewTask = (day) => {
    const next = new URLSearchParams({
      ...(project && { project_id: project }),
      ...(visits && { visit: '1' }),
      ...(day !== undefined && { due: day }),
    });
    nav('/agenda/tasks/new?' + next, board ? {
      state: { fromAgendaKanban: true, agendaSearch: params.toString() },
    } : undefined);
  };
  const dateLabel = (day, options) => new Date(day + 'T12:00:00').toLocaleDateString('en-IN', options);
  const view = board ? 'kanban' : params.get('layout') === 'list' ? 'list' : 'board';
  const requestedEvent = params.get('create') === 'event' && createEvent
    ? {
        kind: visits ? 'site_visit' : undefined,
        is_architect_site_visit: visits,
        date: new Date(cursor + 'T11:00:00'),
        project_id: project || null,
      }
    : null;
  const loading = tasks.isLoading || events.isLoading;
  const controls = { items, today, open, canMove, move };

  return (
    <Page className={'ag-workspace-page' + (board ? ' ag-kanban-page' : '')}>
      <PageHeader
        title={visits ? 'Architect Site Visits' : 'Agenda'}
        actions={
          <>
            {createTask && (
              <Button
                icon={ListPlus}
                onClick={() => openNewTask()}
              >
                New Task
              </Button>
            )}
            {createEvent && (
              <Button variant="primary" icon={CalendarPlus} onClick={() => createEvent(cursor)}>
                New Event
              </Button>
            )}
          </>
        }
      />
      <Toolbar>
        {!visits && (
          <Segmented
            value={view}
            options={views.filter(
              (v) => v.value !== 'kanban' || canOpenFrontendRoute(user, '/agenda/kanban'),
            )}
            onChange={(value) => {
              const next = new URLSearchParams(params);
              if (value === 'list') next.set('layout', 'list');
              else next.delete('layout');
              nav({ pathname: value === 'kanban' ? '/agenda/kanban' : '/agenda', search: next.toString() });
            }}
          />
        )}
        <Segmented
          value={mine ? 'mine' : 'team'}
          onChange={(v) => setParam('scope', v)}
          options={[
            { value: 'team', label: 'Team' },
            { value: 'mine', label: 'Mine' },
          ]}
        />
        <ToolbarSpacer />
        <SearchInput value={search} onChange={setSearch} placeholder="Search tasks and events…" />
        <SelectInput
          aria-label="Project"
          value={project}
          style={{ width: 190 }}
          onChange={(e) => setParam('project', e.target.value)}
        >
          <option value="">All projects</option>
          {project && !projects.has(project) && <option value={project}>Selected project</option>}
          {[...projects]
            .sort((a, b) => a[1].localeCompare(b[1]))
            .map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
        </SelectInput>
      </Toolbar>
      {!allDates && (
        <Toolbar>
          <Button
            icon={ChevronLeft}
            aria-label="Previous"
            onClick={() => setParam('date', moveCalendar(cursor, mode, -1))}
          />
          <Button onClick={() => setParam('date', '')}>Today</Button>
          <Button
            icon={ChevronRight}
            aria-label="Next"
            onClick={() => setParam('date', moveCalendar(cursor, mode, 1))}
          />
          <h2 className="inos-section-title">
            {mode === 'month'
              ? dateLabel(cursor, { month: 'long', year: 'numeric' })
              : mode === 'day'
                ? dateLabel(cursor, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
                : dateLabel(days[0], { day: 'numeric', month: 'short' }) +
                ' – ' +
                dateLabel(days.at(-1), { day: 'numeric', month: 'short', year: 'numeric' })}
          </h2>
          <ToolbarSpacer />
          <Segmented value={mode} options={modes} onChange={(v) => setParam('mode', v)} />
        </Toolbar>
      )}
      <div className="ag-filters">
        {Object.entries(sources)
          .filter(([key]) => !visits || key === 'task' || key === 'event')
          .filter(([key]) => (key === 'task' ? tasksAllowed : calendarAllowed && (!mine || key === 'event')))
          .map(([key, label]) => (
            <button
              type="button"
              key={key}
              data-source={key}
              aria-pressed={!hidden.has(key)}
              onClick={() => {
                const next = new URLSearchParams(params);
                if (hidden.has(key)) next.delete('hide', key);
                else next.append('hide', key);
                setParams(next, { replace: true });
              }}
            >
              {label} <span>{counts[key] || 0}</span>
            </button>
          ))}
        {(hidden.size || search || project) && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              const next = new URLSearchParams(params);
              next.delete('project');
              next.delete('hide');
              setParams(next, { replace: true });
              setSearch('');
            }}
          >
            Clear filters
          </Button>
        )}
      </div>
      {tasks.isError && (
        <p role="alert">
          Tasks unavailable. <Button onClick={tasks.refetch}>Retry tasks</Button>
        </p>
      )}
      {events.isError && (
        <p role="alert">
          Calendar unavailable. <Button onClick={events.refetch}>Retry calendar</Button>
        </p>
      )}
      {!tasksAllowed && !calendarAllowed ? (
        <EmptyState title="This view is unavailable for your account" />
      ) : loading && !records.length ? (
        <Card>
          <Loading />
        </Card>
      ) : visits ? (
        <ArchitectVisits {...controls} />
      ) : board ? (
        <AgendaBoard {...controls} createTask={createTask ? openNewTask : null} createEvent={createEvent} />
      ) : view === 'list' ? (
        <AgendaList {...controls} />
      ) : (
        <AgendaCalendar {...controls} days={days} cursor={cursor} mode={mode} createEvent={createEvent} />
      )}
      {(event || requestedEvent) && (
        <EventModal agenda initial={event || requestedEvent} onClose={() => {
          setEvent(null);
          if (requestedEvent) setParam('create', '');
        }} />
      )}
      {viewing && (
        <ItemModal
          it={viewing}
          onClose={() => setViewing(null)}
          canDelete={can('calendar-events', 'delete')}
          onEdit={
            can('calendar-events', 'update')
              ? (item) => {
                  setViewing(null);
                  setEvent(item);
                }
              : null
          }
        />
      )}
    </Page>
  );
}
