import { has } from '@/common/document-pdf/format';
import { html, styleAttr, type Html } from '@/common/document-pdf/html';
import type { DocumentTerm } from '@/common/document-pdf/document-terms';
import type { WordSection } from '@/common/document-pdf/word-types';
import type { PlanOfAction } from '../models/plan-of-action.model';
import type { PlanOfActionPhase } from '../models/plan-of-action-phase.model';

type TeamEntry = {
  user?: { name?: string | null } | null;
  name?: string | null;
  sort_order?: number;
  role_label?: string | null;
  is_primary?: boolean;
};

export type PoaRecord = Pick<
  PlanOfAction,
  | 'project'
  | 'execution_description'
  | 'total_phases'
  | 'total_duration_min_days'
  | 'total_duration_max_days'
  | 'total_duration_label'
  | 'terms_content_snapshot'
  | 'terms_version'
> & {
  phases?: (PlanOfAction['phases'][number] & {
    PlanOfActionPhase?: PlanOfActionPhase;
  })[];
  team_members?: TeamEntry[];
};

function durationLabel(min?: number | null, max?: number | null) {
  if (!has(min) && !has(max)) return '';
  return !has(min) || !has(max) || Number(min) === Number(max)
    ? `${min ?? max} days`
    : `${min}–${max} days`;
}

function normalizePhases(plan: PoaRecord) {
  return (plan.phases ?? [])
    .map((phase) => {
      const link = phase.PlanOfActionPhase;
      return {
        title: String(phase.title ?? '')
          .replaceAll('_', ' ')
          .toLowerCase()
          .replace(
            /(^|[\s(/-])([a-z])/g,
            (_, prefix, letter) => prefix + letter.toUpperCase(),
          ),
        description: phase.description,
        min: link?.duration_min_days,
        max: link?.duration_max_days,
        parallel: link?.parallel_work_note,
        inclusion: link?.inclusion_note,
        details: link?.details,
        ganttOffset: link?.gantt_start_offset_days,
        ganttDuration: link?.gantt_duration_days,
        sort: link?.sort_order ?? phase.sort_order ?? 0,
      };
    })
    .sort((a, b) => a.sort - b.sort);
}

type Phase = ReturnType<typeof normalizePhases>[number];

function timeline(phases: Phase[]): Html[] {
  const useGantt = phases.some((phase) => Number(phase.ganttDuration) > 0);
  let cursor = 0;
  const timings = phases.map((phase) => {
    if (useGantt)
      return {
        start: Number(phase.ganttOffset) || 0,
        duration: Number(phase.ganttDuration) || 0,
      };
    const days = [phase.min, phase.max].filter(has).map(Number);
    const duration = days.length
      ? days.reduce((sum, value) => sum + value, 0) / days.length
      : 0;
    const start = cursor;
    cursor += duration * 0.5;
    return { start, duration };
  });
  const span = Math.max(
    1,
    ...timings.map(({ start, duration }) => start + duration),
  );

  return phases.map((phase, index) => {
    const { start, duration } = timings[index];
    const left = (start / span) * 100;
    const width =
      duration > 0
        ? Math.min(Math.max(2.5, (duration / span) * 100), 100 - left)
        : null;
    return html`
      ${index === 0 &&
      html`<div class="wd-poa-label">PHASE OVERLAP — INDICATIVE</div>`}
      <div class="wd-poa-gantt__row">
        <span class="wd-poa-gantt__p">P${index + 1}</span>
        <div class="wd-poa-gantt__track">
          <div
            class="wd-poa-gantt__bar${width === null
              ? ' wd-poa-gantt__bar--marker'
              : ''}${/snag|handover/i.test(phase.title)
              ? ' wd-poa-gantt__bar--gold'
              : ''}"
            ${styleAttr({
              left: Math.min(left, 97) + '%',
              ...(width === null ? {} : { width: width + '%' }),
            })}
          >
            ${width !== null &&
            html`<span title="${phase.title}"
              >${phase.title.toUpperCase()}</span
            >`}
          </div>
        </div>
      </div>
      ${index === phases.length - 1 &&
      html`<div class="wd-poa-gantt__axis">
        <span>SITE START</span><span>HANDOVER</span>
      </div>`}
    `;
  });
}

export function buildPoaSections(
  plan: PoaRecord,
  terms: DocumentTerm[],
): WordSection[] {
  const phases = normalizePhases(plan);
  const total =
    (has(plan.total_duration_label) ? plan.total_duration_label : '') ||
    durationLabel(plan.total_duration_min_days, plan.total_duration_max_days);
  const count = plan.total_phases || phases.length;
  const showStats = count > 0 || has(total);
  const sections: WordSection[] = [
    {
      title: 'How the Execution runs',
      headClass: 'wd-poa-head',
      blocks: [
        (has(plan.execution_description) || showStats) &&
          html`<div>
            ${has(plan.execution_description) &&
            html`<p class="wd-poa-lead">${plan.execution_description}</p>`}
            ${showStats &&
            html`<div class="wd-poa-stats">
              ${count > 0 &&
              html`<div>
                <div class="wd-poa-stats__v">
                  ${String(count).padStart(2, '0')}
                </div>
                <div class="wd-poa-stats__l">
                  Execution phases from services to handover
                </div>
              </div>`}
              ${has(total) &&
              html`<div>
                <div class="wd-poa-stats__v">${total}</div>
                <div class="wd-poa-stats__l">
                  Indicative site duration with overlaps, subject to Terms
                </div>
              </div>`}
            </div>`}
          </div>`,
        ...timeline(phases),
      ],
    },
  ];

  if (phases.length)
    sections.push({
      title: 'PLAN OF ACTION',
      headClass: 'wd-poa-head wd-sec--plain',
      blocks: [
        {
          table: {
            className: 'wd-table--open wd-poa-t',
            cols: ['', 'Phase', 'Detail', 'Timeline'],
            template: '12.3mm 42.3mm 1fr 31.7mm',
            items: phases.map((phase, index) => ({
              cells: [
                {
                  text: String(index + 1).padStart(2, '0'),
                  className: 'wd-poa-t__no',
                },
                { text: phase.title, className: 'wd-poa-t__phase' },
                {
                  text: [phase.description, phase.details]
                    .filter(has)
                    .join('\n\n'),
                  sub: [
                    has(phase.parallel) && 'PARALLEL — ' + phase.parallel,
                    has(phase.inclusion) && 'INCLUDES — ' + phase.inclusion,
                  ]
                    .filter(Boolean)
                    .join('\n'),
                  className: 'wd-poa-t__detail',
                },
                {
                  text: durationLabel(phase.min, phase.max).toUpperCase(),
                  className: 'wd-poa-t__time',
                },
              ],
            })),
          },
        },
      ],
    });

  const team = [...(plan.team_members ?? [])]
    .filter((member) => has(member.user?.name || member.name))
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  if (team.length)
    sections.push({
      title: 'Your team',
      newPage: false,
      headClass: 'wd-poa-head wd-poa-head--sub wd-sec--plain',
      blocks: [
        {
          table: {
            className: 'wd-table--open wd-poa-t',
            keepWhole: team.length <= 5,
            cols: ['Name', 'Role'],
            template: '54.6mm 1fr',
            items: team.map((member) => ({
              cells: [
                {
                  text: member.user?.name || member.name,
                  className: 'wd-poa-t__phase',
                },
                [member.role_label, member.is_primary && 'Primary contact']
                  .filter(Boolean)
                  .join(' · '),
              ],
            })),
          },
        },
      ],
    });

  if (terms.length)
    sections.push({
      title: 'Terms & Conditions',
      headClass: 'wd-poa-head wd-poa-head--terms',
      blocks: terms.map(
        (term, index) =>
          html`<div class="wd-poa-term">
            <span class="wd-poa-term__n"
              >${String(index + 1).padStart(2, '0')}</span
            >
            <div>
              ${term.title &&
              html`<div class="wd-poa-term__t">${term.title}</div>`}
              ${term.body &&
              html`<div class="wd-poa-term__b">${term.body}</div>`}
            </div>
          </div>`,
      ),
    });

  return sections;
}
