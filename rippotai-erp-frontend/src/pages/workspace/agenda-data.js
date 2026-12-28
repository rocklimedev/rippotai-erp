export const sources = {
  task: 'Tasks',
  event: 'Events',
  milestone: 'Milestones',
  payment: 'Payments',
  site_visit: 'Site visits',
};

export const lanes = [
  ['overdue', 'Overdue'],
  ['today', 'Today'],
  ['tomorrow', 'Tomorrow'],
  ['later', 'Later'],
  ['unscheduled', 'Unscheduled'],
  ['past', 'Past Events & Closed Work'],
];

export function dateKey(value) {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parsed = new Date(value + 'T12:00:00');
    return dateKey(parsed) === value ? value : '';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
}

export function shiftDay(day, count) {
  const date = new Date(day + 'T12:00:00');
  date.setDate(date.getDate() + count);
  return dateKey(date);
}

export function calendarDays(cursor, mode) {
  if (mode === 'day') return [cursor];
  const start = new Date(cursor + 'T12:00:00');
  if (mode === 'month') start.setDate(1);
  if (mode !== 'schedule') start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const first = dateKey(start);
  const last = new Date(cursor + 'T12:00:00');
  last.setMonth(last.getMonth() + 1, 0);
  const weeks = Math.ceil((Math.round((last - start) / 86400000) + 1) / 7);
  const count = mode === 'week' ? 7 : mode === 'schedule' ? 30 : weeks * 7;
  return Array.from({ length: count }, (_, i) => shiftDay(first, i));
}

export function moveCalendar(cursor, mode, direction) {
  if (mode !== 'month') return shiftDay(cursor, direction * (mode === 'day' ? 1 : mode === 'week' ? 7 : 30));
  const date = new Date(cursor + 'T12:00:00');
  date.setMonth(date.getMonth() + direction, 1);
  return dateKey(date);
}

// The feed contains a second copy of dated tasks. The full task register also
// contains undated tasks and is authoritative for status and assignee changes.
export function agendaItems(tasks, feed) {
  const records = feed.filter((entry) => entry.source !== 'task');
  for (const task of tasks) {
    records.push({
      ...task,
      source: 'task',
      key: 'task:' + task.id,
      date: task.due_date,
      project_name: task.project?.name,
      assignee_name: task.assignee?.name,
    });
  }
  return records
    .map((entry) => ({
      ...entry,
      is_architect_site_visit:
        ['task', 'event'].includes(entry.source) && [true, 1, '1'].includes(entry.is_architect_site_visit),
      day: dateKey(entry.date),
      closed: ['completed', 'done', 'paid', 'cancelled', 'closed', 'rejected', 'skipped'].includes(
        String(entry.status).toLowerCase(),
      ),
    }))
    .sort(
      (a, b) =>
        a.day.localeCompare(b.day) ||
        String(a.date).localeCompare(String(b.date)) ||
        String(a.title).localeCompare(String(b.title)),
    );
}

export function groupByDate(items, today) {
  const tomorrow = shiftDay(today, 1);
  const groups = { overdue: [], today: [], tomorrow: [], later: [], unscheduled: [], past: [] };
  for (const item of items) {
    if (item.closed) groups.past.push(item);
    else if (!item.day) groups.unscheduled.push(item);
    else if (item.day === today) groups.today.push(item);
    else if (item.day === tomorrow) groups.tomorrow.push(item);
    else if (item.day > tomorrow) groups.later.push(item);
    else if (item.source === 'event' || item.source === 'site_visit') groups.past.push(item);
    else groups.overdue.push(item);
  }
  groups.past.reverse();
  return groups;
}
