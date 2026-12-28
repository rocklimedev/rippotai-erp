import assert from 'node:assert/strict';
import test from 'node:test';
import { agendaItems, calendarDays, dateKey, groupByDate, lanes, moveCalendar, shiftDay } from './agenda-data.js';

test('the task register wins over copies in the calendar feed and keeps undated tasks', () => {
  const result = agendaItems(
    [
      { id: '1', title: 'Check layout', due_date: '2026-12-23', assignee: { name: 'A' } },
      { id: '2', title: 'Collect quotes' },
    ],
    [
      { source: 'task', id: '1', title: 'Old title', date: '2026-12-20' },
      { source: 'event', id: '1', title: 'Client review', date: '2026-12-23' },
    ],
  );
  assert.equal(result.length, 3);
  assert.equal(result.find((item) => item.id === '2').day, '');
  assert.equal(result.find((item) => item.key === 'task:1').assignee_name, 'A');
  assert.equal(result.filter((item) => item.day === '2026-12-23').length, 2);
});

test('date columns cover each source once and keep past meetings and paid items out of overdue', () => {
  const items = agendaItems(
    [
      { id: 'late', due_date: '2026-12-30' },
      { id: 'done', status: 'completed', due_date: '2026-12-30' },
      { id: 'undated' },
    ],
    [
      { id: 'review', source: 'event', date: '2026-12-31' },
      { id: 'past', source: 'event', date: '2026-12-30' },
      { id: 'paid', source: 'payment', status: 'PAID', date: '2026-12-30' },
      { id: 'visit', source: 'site_visit', date: '2027-01-01' },
      { id: 'next', source: 'milestone', date: '2027-01-02' },
    ],
  );
  const groups = groupByDate(items, '2026-12-31');
  const ids = (lane) => groups[lane].map((entry) => entry.id).sort();
  assert.deepEqual(ids('overdue'), ['late']);
  assert.deepEqual(ids('today'), ['review']);
  assert.deepEqual(ids('tomorrow'), ['visit']);
  assert.deepEqual(ids('later'), ['next']);
  assert.deepEqual(ids('unscheduled'), ['undated']);
  assert.deepEqual(ids('past'), ['done', 'paid', 'past']);
});

test('month, week and schedule ranges cross local dates without skipping February', () => {
  assert.equal(moveCalendar('2026-01-31', 'month', 1), '2026-02-01');
  assert.equal(shiftDay('2024-02-28', 1), '2024-02-29');
  assert.equal(dateKey('2026-15-45'), '');
  assert.equal(dateKey('2026-12-23'), '2026-12-23');
  const days = calendarDays('2026-03-08', 'month');
  assert.equal(days[0], '2026-02-23');
  assert.equal(days.at(-1), '2026-04-05');
  assert.equal(calendarDays('2026-03-08', 'week').length, 7);
  assert.equal(calendarDays('2026-03-08', 'schedule').length, 30);
  assert.deepEqual(calendarDays('2026-03-08', 'day'), ['2026-03-08']);
  assert.equal(moveCalendar('2026-03-08', 'day', -1), '2026-03-07');
});

test('closed work always goes to the visible past lane regardless of its scheduled date', () => {
  const today = '2026-12-31';
  const items = agendaItems(
    [
      { id: 'done-today', status: 'completed', due_date: today },
      { id: 'done-future', status: 'completed', due_date: '2027-01-05' },
      { id: 'done-undated', status: 'completed' },
      { id: 'open-today', status: 'todo', due_date: today },
    ],
    [{ id: 'cancelled', source: 'event', status: 'cancelled', date: '2027-01-01' }],
  );
  const groups = groupByDate(items, today);
  assert.equal(lanes.at(-1)[0], 'past');
  assert.deepEqual(groups.past.map((item) => item.id).sort(), ['cancelled', 'done-future', 'done-today', 'done-undated']);
  assert.deepEqual(groups.today.map((item) => item.id), ['open-today']);
  assert.equal(Object.values(groups).flat().length, items.length);
});

test('architect visits include marked tasks and events only, independent of event type and date', () => {
  const records = agendaItems(
    [
      { id: 'a', is_architect_site_visit: true },
      { id: 'b', is_architect_site_visit: false },
    ],
    [
      { source: 'event', id: 'c', date: '2026-12-01', is_architect_site_visit: 1 },
      { source: 'event', id: 'd', kind: 'site_visit', is_architect_site_visit: 0 },
      { source: 'site_visit', id: 'e', is_architect_site_visit: true },
    ],
  );
  assert.deepEqual(
    records.filter((item) => item.is_architect_site_visit).map((item) => item.id),
    ['a', 'c'],
  );
});
