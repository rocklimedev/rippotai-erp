import { CalendarDays, Check, ChevronLeft, ChevronRight, ListTodo, MapPin, Plus } from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAccess } from '@/hooks/use-permission';
import { agendaSources, canUseAgendaPath } from '@/lib/permissions';
import { canOpenFrontendRoute } from '@/lib/frontend-route-access';
import { useGetWsMyTasksQuery, useGetWsTasksQuery } from '@/api/workspace/workspace.api';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { calendarDays, dateKey, moveCalendar, sources } from './agenda-data';
import './agenda.css';

const root = '/agenda';
const taskPages = ['/agenda/tasks/all', '/agenda/tasks/mine'];
const calendarPages = [root, root + '/kanban', root + '/architect-site-visits'];

export default function AgendaRail({ rows, compact, mobileOpen, onCloseMobile, menuButtonRef }) {
  const { pathname } = useLocation();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const { user, can } = useAccess();
  const access = agendaSources(user);
  const calendarPage = calendarPages.includes(pathname);
  const mine = params.get('scope') === 'mine';
  const today = dateKey(new Date());
  const selected = dateKey(params.get('date')) || today;
  const month = dateKey(params.get('miniMonth')) || selected;
  const days = calendarDays(month, 'month');
  const personalTasks = mine || pathname === root + '/tasks/mine';
  const taskPath = (personalTasks ? [...taskPages].reverse() : taskPages).find((path) => canUseAgendaPath(user, path));
  const allTasks = useGetWsTasksQuery({}, { skip: taskPath !== taskPages[0] });
  const myTasks = useGetWsMyTasksQuery(undefined, { skip: taskPath !== taskPages[1] });
  const taskData = taskPath === taskPages[1] ? myTasks.currentData : allTasks.currentData;
  const openCount = Array.isArray(taskData) ? taskData.filter((task) => task.status !== 'completed').length : null;
  const canCreateTask = access.tasks && can('tasks', 'create') && canUseAgendaPath(user, root + '/tasks/new');
  const canCreateEvent = access.calendar && can('calendar-events', 'create') &&
    canOpenFrontendRoute(user, mine ? '/calendar/mine' : '/calendar/team');
  const calendarAllowed = access.calendar && canOpenFrontendRoute(user, mine ? '/calendar/mine' : '/calendar/team');
  const tasksAllowed = access.tasks && canOpenFrontendRoute(user, mine ? '/tasks/mine' : '/tasks/all');
  const hidden = new Set(params.getAll('hide'));
  const calendarParams = (day) => {
    const next = calendarPage ? new URLSearchParams(params) : new URLSearchParams();
    if (!calendarPage && params.get('project')) next.set('project', params.get('project'));
    next.delete('miniMonth');
    next.delete('create');
    next.set('date', day);
    return next;
  };
  const chooseDay = (day) => {
    const next = calendarParams(day);
    nav({ pathname: root, search: next.toString() });
    onCloseMobile?.();
  };
  const changeMonth = (direction) => {
    const next = new URLSearchParams(params);
    next.set('miniMonth', moveCalendar(month, 'month', direction));
    setParams(next, { replace: true });
  };
  const toggleSource = (key) => {
    const next = new URLSearchParams(params);
    if (hidden.has(key)) next.delete('hide', key);
    else next.append('hide', key);
    setParams(next, { replace: true });
  };
  const newTaskParams = new URLSearchParams();
  if (params.get('project')) newTaskParams.set('project_id', params.get('project'));
  if (pathname.endsWith('/architect-site-visits')) newTaskParams.set('visit', '1');
  const newTask = root + '/tasks/new?' + newTaskParams.toString();
  const eventParams = calendarParams(selected);
  eventParams.set('create', 'event');
  const newEvent = { pathname: pathname.endsWith('/architect-site-visits') ? pathname : root, search: eventParams.toString() };
  const visitPath = root + '/architect-site-visits';

  const railContents = (
    <>
      {(canCreateTask || canCreateEvent) && (
        <details className="ag-create-menu">
          <summary><Plus size={18} /> Create</summary>
          <div>
            {canCreateTask && <Link to={newTask}><ListTodo size={16} /> New task</Link>}
            {canCreateEvent && <Link to={newEvent}><CalendarDays size={16} /> New event</Link>}
          </div>
        </details>
      )}
      <div className="ag-mini-calendar">
        <div className="ag-mini-head">
          <strong>{new Date(month + 'T12:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</strong>
          <div>
            <button type="button" aria-label="Previous month" onClick={() => changeMonth(-1)}><ChevronLeft size={16} /></button>
            <button type="button" aria-label="Next month" onClick={() => changeMonth(1)}><ChevronRight size={16} /></button>
          </div>
        </div>
        <div className="ag-mini-grid">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, i) => <span key={i}>{label}</span>)}
          {days.map((day) => (
            <button type="button" key={day} data-outside={day.slice(0, 7) !== month.slice(0, 7)}
              aria-label={new Date(day + 'T12:00:00').toLocaleDateString('en-IN', { dateStyle: 'full' })}
              aria-current={day === today ? 'date' : undefined} aria-pressed={day === selected}
              onClick={() => chooseDay(day)}>
              {Number(day.slice(-2))}
            </button>
          ))}
        </div>
      </div>
      {calendarPage && (
        <details className="ag-rail-section" open>
          <summary>My calendars</summary>
          {Object.entries(sources)
            .filter(([key]) => pathname !== visitPath || key === 'task' || key === 'event')
            .filter(([key]) => key === 'task' ? tasksAllowed : calendarAllowed && (!mine || key === 'event'))
            .map(([key, label]) => (
              <button type="button" className="ag-source-toggle" data-source={key} key={key}
                aria-pressed={!hidden.has(key)} onClick={() => toggleSource(key)}>
                <span className="ag-source-check">{!hidden.has(key) && <Check size={13} />}</span>{label}
              </button>
            ))}
        </details>
      )}
      <details className="ag-rail-section" open>
        <summary>Agenda workspace</summary>
        <Link to={root} className={calendarPage && pathname !== visitPath ? 'ag-active' : ''}>
          <CalendarDays size={17} /> Calendar
        </Link>
        {taskPath && <Link to={taskPath + '?layout=list&status=open'} className={pathname.startsWith(root + '/tasks') ? 'ag-active' : ''}>
          <ListTodo size={17} /> Open task list {openCount !== null && <span className="ag-rail-count">{openCount}</span>}
        </Link>}
        {canUseAgendaPath(user, visitPath) && <Link to={visitPath} className={pathname === visitPath ? 'ag-active' : ''}>
          <MapPin size={17} /> Architect site visits
        </Link>}
        {canCreateTask && <Link to={newTask}><Plus size={17} /> New task</Link>}
        {rows.filter((row) => row.to.endsWith('/notes') || row.to.endsWith('/crucial-work')).map((row) => (
          <Link key={row.to} to={row.to} className={pathname === row.to ? 'ag-active' : ''}>{row.label}</Link>
        ))}
      </details>
    </>
  );

  if (compact) {
    return (
      <Sheet open={mobileOpen} onOpenChange={(open) => !open && onCloseMobile?.()}>
        <SheetContent
          side="left"
          className="ag-mobile-drawer"
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            menuButtonRef?.current?.focus();
          }}
        >
          <SheetTitle className="ag-mobile-drawer-title">Agenda menu</SheetTitle>
          <div className="ag-workspace-rail ag-workspace-rail--drawer" onClick={(event) => {
            if (event.target.closest('a')) onCloseMobile?.();
          }}>
            {railContents}
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  return <aside className="ag-workspace-rail" aria-label="Agenda workspace">{railContents}</aside>;
}
