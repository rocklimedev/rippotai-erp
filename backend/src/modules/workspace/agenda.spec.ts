import { WorkspaceService } from './workspace.service';

function fixture() {
  const query = jest.fn(async (sql: string) => {
    if (sql.includes('FROM calendar_events')) return [{ id: 'e', starts_at: '2026-12-21', attendees: '[]' }];
    if (sql.includes('FROM tasks')) return [{ id: 't', due_date: '2026-12-22' }];
    if (sql.includes('FROM milestones')) return [{ id: 'm', due_date: '2026-12-23' }];
    if (sql.includes('FROM payment_schedule_milestones')) return [{ id: 'p', due_date: '2026-12-24' }];
    return [{ id: 's', scheduled_date: '2026-12-25' }];
  });
  return { service: new WorkspaceService({ query } as any), query };
}

describe('Agenda calendar sources', () => {
  it('keeps the standalone calendar range and task deadlines', async () => {
    const { service, query } = fixture();
    const result = await service.calendarFeed({});
    expect(result.items.map((item) => item.source)).toEqual([
      'event',
      'task',
      'milestone',
      'payment',
      'site_visit',
    ]);
    expect(query.mock.calls.every(([sql]) => sql.includes('BETWEEN'))).toBe(true);
  });
  it.each(['board', 'calendar'] as const)('loads %s without duplicating tasks', async (agenda) => {
    const { service, query } = fixture();
    const result = await service.calendarFeed({ agenda });
    expect(result.items.map((item) => item.source)).toEqual(['event', 'milestone', 'payment', 'site_visit']);
    expect(query).toHaveBeenCalledTimes(4);
    for (const [sql] of query.mock.calls) expect(sql.includes('BETWEEN')).toBe(agenda === 'calendar');
  });
  it('limits Mine to created or attended events', async () => {
    const { service, query } = fixture();
    const result = await service.calendarFeed({ agenda: 'board', mine: true, user: { id: 'me' } });
    expect(result.items.map((item) => item.key)).toEqual(['event:e']);
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][0]).toContain('e.created_by = :uid OR JSON_CONTAINS');
  });
});
