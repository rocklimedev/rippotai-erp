import { planOfActionHtml } from './poa-html';
import type { PoaRecord } from './poa-sections';

it('uses the saved phase order, duration, Gantt timing, team and terms', () => {
  const plan = {
    project: { name: 'Site <One>' },
    execution_description: 'Protect the lobby.',
    total_duration_min_days: 12,
    total_duration_max_days: 20,
    phases: [
      {
        title: 'HANDOVER',
        PlanOfActionPhase: {
          sort_order: 2,
          gantt_start_offset_days: 10,
          gantt_duration_days: 10,
        },
      },
      {
        title: 'SITE_PREPARATION',
        PlanOfActionPhase: {
          sort_order: 1,
          duration_min_days: 10,
          gantt_duration_days: 10,
          inclusion_note: '<Detail>',
        },
      },
    ],
    team_members: [
      { user: { name: 'Site lead' }, role_label: 'Engineer', is_primary: true },
    ],
  } as PoaRecord;
  const layout = planOfActionHtml(
    plan,
    [{ body: 'Terms & approvals' }],
    { client: 'Client name' },
    '',
  );
  const blocks = layout.measurementHtml.match(/class="pd-block"/g) ?? [];
  const markup = layout.printHtml(blocks.map(() => 100));

  expect(markup).toContain('Site &lt;One&gt;');
  expect(markup).toContain('Client name');
  expect(markup).toContain('12–20 days');
  expect(markup.indexOf('SITE PREPARATION')).toBeLessThan(
    markup.indexOf('HANDOVER'),
  );
  expect(markup).toContain('width:50%');
  expect(markup).toContain('INCLUDES — &lt;Detail&gt;');
  expect(markup).toContain('Engineer · Primary contact');
  expect(markup).toContain('Terms &amp; approvals');
});
