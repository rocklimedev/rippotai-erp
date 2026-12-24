import { useState } from 'react';
import { CalendarClock, Plus } from 'lucide-react';
import { Button, Card, EmptyState, Pill, TextInput } from '@/components/inos';
import { Modal } from '@/components/forms/commerce-form-ui';
import { groupByDate, lanes, shiftDay, sources } from './agenda-data';
import { fmtDate, fmtTime } from './shared';
import { priorityMeta, statusMeta } from './taskMeta';

const prettyDay = (day) => fmtDate(day + 'T12:00:00', { weekday: 'short', day: 'numeric', month: 'short' });
const dragType = 'application/x-agenda-task';

function dropProps(items, onDrop) {
  if (!onDrop) return {};
  return {
    onDragOver(e) {
      if (!e.dataTransfer.types.includes(dragType)) return;
      e.preventDefault();
      e.currentTarget.classList.add('ag-drop');
    },
    onDragLeave(e) {
      if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove('ag-drop');
    },
    onDrop(e) {
      e.preventDefault();
      e.currentTarget.classList.remove('ag-drop');
      const key = e.dataTransfer.getData(dragType);
      const task = items.find((item) => item.source === 'task' && item.key === key);
      if (task) onDrop(task);
    },
  };
}

function Entry({ item, open, move, canMove, compact = false }) {
  const task = item.source === 'task';
  const editable = canMove(item);
  const timed = item.source === 'event' && !item.all_day;
  const priority = task && priorityMeta(item.priority);
  const status = task ? statusMeta(item.status).label : item.status?.replaceAll('_', ' ');
  return (
    <article
      className={compact ? 'ag-entry ag-compact' : 'ag-entry'}
      data-source={item.source}
      draggable={editable}
      onDragStart={(e) => {
        if (!editable) return;
        e.dataTransfer.setData(dragType, item.key);
        e.dataTransfer.effectAllowed = 'move';
      }}
    >
      <button type="button" className="ag-open" title={item.title} onClick={() => open(item)}>
        {!compact && (
          <span className="ag-eyebrow">
            {task ? (item.is_crucial ? 'Crucial task' : 'Task') : sources[item.source]}
            {timed && ' · ' + fmtTime(item.date)}
          </span>
        )}
        <span className={'ag-name' + (item.closed ? ' ag-closed' : '')}>
          {compact && timed && fmtTime(item.date) + ' '}
          {item.is_architect_site_visit ? 'Architect Site Visit · ' : ''}
          {item.title}
        </span>
        {!compact && (item.project_name || item.assignee_name || item.location) && (
          <span className="ag-detail">
            {[item.project_name, item.assignee_name, item.location].filter(Boolean).join(' · ')}
          </span>
        )}
        {!compact && item.is_architect_site_visit && item.attendees?.length > 0 && (
          <span className="ag-detail">Attendees · {item.attendees.join(', ')}</span>
        )}
      </button>
      {!compact && (
        <>
          <div className="ag-tags">
            {status && (
              <Pill size="sm" tone={task ? statusMeta(item.status).tone : 'mute'}>
                {status}
              </Pill>
            )}
            {task && (
              <Pill size="sm" tone={priority.tone} dot={false}>
                {priority.label}
              </Pill>
            )}
          </div>
          {editable ? (
            <label className="ag-date">
              <CalendarClock size={14} />
              <input
                type="date"
                aria-label={'Due date for ' + item.title}
                value={item.day}
                onChange={(e) => {
                  if (e.target.validity.valid) move(item, e.target.value);
                }}
              />
            </label>
          ) : (
            item.day && <span className="ag-detail">{prettyDay(item.day)}</span>
          )}
        </>
      )}
    </article>
  );
}

function EntryList({ entries, controls }) {
  return (
    <div className="ag-list">
      {entries.map((item) => (
        <Entry key={item.key} item={item} {...controls} />
      ))}
    </div>
  );
}

export function ArchitectVisits({ items, today, ...controls }) {
  if (!items.length)
    return (
      <EmptyState
        title="No architect site visits found"
        subtitle="Mark a task or event as an Architect Site Visit in Agenda."
      />
    );
  const groups = new Map();
  for (const item of items) {
    if (!groups.has(item.day)) groups.set(item.day, []);
    groups.get(item.day).push(item);
  }
  const days = [...groups.keys()];
  const ordered = [
    ...days.filter((day) => day >= today),
    ...days.filter((day) => day && day < today).reverse(),
  ];
  if (groups.has('')) ordered.push('');
  return (
    <Card>
      {ordered.map((day) => (
        <section key={day} className="ag-schedule">
          <h2>
            {day
              ? fmtDate(day + 'T12:00:00', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })
              : 'Unscheduled'}
          </h2>
          <EntryList entries={groups.get(day)} controls={controls} />
        </section>
      ))}
    </Card>
  );
}

export function AgendaBoard({ items, today, ...controls }) {
  const groups = groupByDate(items, today);
  const [pastOpen, setPastOpen] = useState(false);
  const [later, setLater] = useState(null);
  const [due, setDue] = useState('');
  const targets = { today, tomorrow: shiftDay(today, 1), unscheduled: '' };
  return (
    <>
      <div className="ag-board">
        {lanes.map(([key, label]) => (
          <section
            key={key}
            className="ag-lane"
            data-lane={key}
            aria-label={label}
            {...dropProps(
              items,
              key === 'overdue'
                ? null
                : (task) => {
                    if (key === 'later') {
                      setLater(task);
                      setDue(shiftDay(today, 2));
                    } else controls.move(task, targets[key]);
                  },
            )}
          >
            <h2>
              {label}
              <span>{groups[key].length}</span>
            </h2>
            {groups[key].map((item) => (
              <Entry key={item.key} item={item} {...controls} />
            ))}
            {!groups[key].length && <div className="ag-empty">No items</div>}
          </section>
        ))}
      </div>
      {groups.past.length > 0 && (
        <details className="ag-extra" onToggle={(e) => setPastOpen(e.currentTarget.open)}>
          <summary>Past events and closed work ({groups.past.length})</summary>
          {pastOpen && <EntryList entries={groups.past} controls={controls} />}
        </details>
      )}
      {later && (
        <Modal
          title="Choose a due date"
          subtitle={later.title}
          onClose={() => setLater(null)}
          footer={
            <Button
              variant="primary"
              disabled={due < shiftDay(today, 2)}
              onClick={() => {
                controls.move(later, due);
                setLater(null);
              }}
            >
              Reschedule
            </Button>
          }
        >
          <TextInput
            type="date"
            aria-label="Due date"
            min={shiftDay(today, 2)}
            value={due}
            onChange={(e) => setDue(e.target.value)}
          />
        </Modal>
      )}
    </>
  );
}

export function AgendaCalendar({ items, days, today, cursor, mode, createEvent, ...controls }) {
  const byDay = new Map();
  for (const item of items) {
    if (!byDay.has(item.day)) byDay.set(item.day, []);
    byDay.get(item.day).push(item);
  }
  const unscheduled = byDay.get('') || [];
  const scheduled = days.filter((day) => byDay.has(day));
  return (
    <>
      {mode === 'schedule' ? (
        <Card>
          {!scheduled.length && <EmptyState title="Nothing scheduled in this period" />}
          {scheduled.map((day) => (
            <section className="ag-schedule" key={day}>
              <h2>{prettyDay(day)}</h2>
              <EntryList entries={byDay.get(day)} controls={controls} />
            </section>
          ))}
        </Card>
      ) : (
        <div className="ag-scroll">
          <div className={'ag-calendar ag-' + mode}>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((name) => (
              <div className="ag-weekday" key={name}>
                {name}
              </div>
            ))}
            {days.map((day) => (
              <section
                key={day}
                className="ag-day"
                aria-label={prettyDay(day)}
                data-outside={mode === 'month' && day.slice(0, 7) !== cursor.slice(0, 7)}
                {...dropProps(items, (task) => controls.move(task, day))}
              >
                <div className="ag-day-head">
                  <time dateTime={day} aria-current={day === today ? 'date' : undefined}>
                    {Number(day.slice(-2))}
                  </time>
                  {createEvent && (
                    <button
                      type="button"
                      aria-label={'Add event on ' + prettyDay(day)}
                      onClick={() => createEvent(day)}
                    >
                      <Plus size={15} />
                    </button>
                  )}
                </div>
                <div className="ag-day-items">
                  {(byDay.get(day) || []).map((item) => (
                    <Entry key={item.key} item={item} compact {...controls} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      )}
      {unscheduled.length > 0 && (
        <details className="ag-extra" {...dropProps(items, (task) => controls.move(task, ''))}>
          <summary>Unscheduled tasks ({unscheduled.length})</summary>
          <EntryList entries={unscheduled} controls={controls} />
        </details>
      )}
    </>
  );
}
