import { has, fmtDate } from '@/common/document-pdf/format';
import { html, styleAttr } from '@/common/document-pdf/html';
import { signature } from '@/common/document-pdf/word-html';
import type { WordSection } from '@/common/document-pdf/word-types';
import type { PaymentSchedule } from '../models/payment-schedule.model';
import type { PaymentScheduleMilestone } from '../models/payment-schedule-milestone.model';
import type { DocumentTerm } from '@/common/document-pdf/document-terms';

const money = (value: number) =>
  Number.isFinite(Number(value))
    ? '₹' + Number(value).toLocaleString('en-IN', { maximumFractionDigits: 0 })
    : '';
const titleCase = (value: string) =>
  value
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(
      /(^|[\s(/-])([a-z])/g,
      (_, prefix, letter) => prefix + letter.toUpperCase(),
    );

const shareAmount = (m: PaymentScheduleMilestone, contract: number) =>
  Number(m.amount) ||
  (contract ? (contract * (Number(m.percentage) || 0)) / 100 : 0);

const pct = (v: number | null) =>
  `${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`;

const DONUT = [
  '#0D3D2F',
  '#14503D',
  '#1B634B',
  '#247659',
  '#3C8A70',
  '#6FA593',
  '#8DB8A9',
  '#A9C9BE',
];

function sortMilestones(schedule: PaymentSchedule) {
  return [...(schedule.milestones || [])].sort(
    (a, b) =>
      Number(a.sortOrder ?? a.milestoneNumber ?? 0) -
      Number(b.sortOrder ?? b.milestoneNumber ?? 0),
  );
}

const isHandover = (m: PaymentScheduleMilestone) =>
  /snag|handover|retention/i.test(`${m.title} ${m.milestoneCode || ''}`);

/** Donut of milestone shares with M1…Mn labels and "100% CONTRACT VALUE" in the middle. */
function donut({ milestones }: { milestones: PaymentScheduleMilestone[] }) {
  const total =
    milestones.reduce((s, m) => s + (Number(m.percentage) || 0), 0) || 1;
  const R = 50;
  const r = 32;
  const cx = 70;
  const cy = 70;
  const pt = (rad, ang) => [cx + rad * Math.cos(ang), cy + rad * Math.sin(ang)];
  let angle = -Math.PI / 2;
  const segs = milestones.map((m, i) => {
    const share = Number(m.percentage) || 0;
    const a0 = angle;
    // SVG arcs with identical start and end points do not draw a full circle.
    const a1 = a0 + Math.min(share / total, 0.999999) * Math.PI * 2;
    angle = a1;
    const [x0, y0] = pt(R, a0);
    const [x1, y1] = pt(R, a1);
    const [x2, y2] = pt(r, a1);
    const [x3, y3] = pt(r, a0);
    const big = a1 - a0 > Math.PI ? 1 : 0;
    const mid = (a0 + a1) / 2;
    const seg = {
      d: `M${x0} ${y0} A${R} ${R} 0 ${big} 1 ${x1} ${y1} L${x2} ${y2} A${r} ${r} 0 ${big} 0 ${x3} ${y3} Z`,
      fill:
        i === milestones.length - 1 && isHandover(m)
          ? '#D9B061'
          : DONUT[i % DONUT.length],
      label: pt((R + r) / 2, mid),
      tag: pt(R + 9, mid),
      pct: share,
      n: m.milestoneNumber || i + 1,
    };
    return seg;
  });
  return html`<svg class="wd-ps-donut" viewBox="0 0 140 140" aria-hidden="true">
    ${segs.map(
      (s) =>
        html`<path
          d="${s.d}"
          fill="${s.fill}"
          stroke="#fff"
          stroke-width="1.2"
        ></path>`,
    )}${segs.map(
      (s) =>
        html`<g
          >${s.pct >= 4 &&
          html`<text
            x="${s.label[0]}"
            y="${s.label[1] + 1.8}"
            text-anchor="middle"
            font-size="5.4"
            fill="#fff"
            font-family="Lato"
            >${`${s.pct.toLocaleString('en-IN', { maximumFractionDigits: 1 })}%`}</text
          >`}<text
            x="${s.tag[0]}"
            y="${s.tag[1] + 1.6}"
            text-anchor="middle"
            font-size="4.6"
            fill="#0D3D2F"
            font-family="Lato"
            >M${s.n}</text
          ></g
        >`,
    )}
    <text
      x="${cx}"
      y="${cy + 3}"
      text-anchor="middle"
      font-size="14"
      fill="#101010"
      font-family="Lato"
      font-weight="300"
    >
      100%
    </text>
    <text
      x="${cx}"
      y="${cy + 10.5}"
      text-anchor="middle"
      font-size="3.4"
      letter-spacing="0.9"
      fill="#7E9A92"
      font-family="Lato"
    >
      CONTRACT VALUE
    </text>
  </svg>`;
}

const monthsBetween = (a?: Date | null, b?: Date | null) => {
  if (!a || !b) return null;
  const d =
    (new Date(b).getTime() - new Date(a).getTime()) /
    (1000 * 60 * 60 * 24 * 30.44);
  return Number.isFinite(d) && d > 0 ? Math.max(1, Math.round(d)) : null;
};

export function buildScheduleSections(
  schedule: PaymentSchedule,
  terms: DocumentTerm[],
  signer?: { signature?: string | null; signerName?: string },
): WordSection[] {
  const milestones = sortMilestones(schedule);
  const totalPct = milestones.reduce(
    (s, m) => s + (Number(m.percentage) || 0),
    0,
  );
  const maxPct = Math.max(
    ...milestones.map((m) => Number(m.percentage) || 0),
    1,
  );
  const contract = Number(schedule.totalContractValue) || 0;
  const gst =
    Number(schedule.gstAmount) ||
    (schedule.gstRate != null
      ? (contract * Number(schedule.gstRate)) / 100
      : 0);
  const payable = Number(schedule.totalPayable) || contract + gst;
  const dues = milestones
    .map((m) => m.dueDate)
    .filter((date): date is Date => date != null)
    .sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
  const months = monthsBetween(dues[0], dues[dues.length - 1]);
  const last = milestones[milestones.length - 1];
  const sections: WordSection[] = [];

  /* PAYMENT PLAN */
  sections.push({
    title: 'PAYMENT PLAN',

    headClass: 'wd-ps-head',
    blocks: [
      html`<div class="wd-ps-panel">
        ${milestones.length > 0 && donut({ milestones })}
        <div class="wd-ps-stats">
          ${[
            [
              String(milestones.length).padStart(2, '0'),
              'Payment milestones from booking to handover',
            ],
            [
              months ? String(months) : '',
              'Months from the first to the last milestone due date',
            ],
            [
              last ? pct(last.percentage) : '',
              last ? last.releaseTrigger || last.title : '',
            ],
          ].map(
            ([v, l]) =>
              html`<div class="wd-ps-stat">
                <span class="wd-ps-stat__v">${v}</span
                ><span class="wd-ps-stat__l">${l}</span>
              </div>`,
          )}
        </div>
      </div>`,
      ...milestones.map((m, i) => {
        const w = ((Number(m.percentage) || 0) / maxPct) * 100;
        const gold = i === milestones.length - 1 && isHandover(m);
        const inside = w >= 32;
        const amount = shareAmount(m, contract);
        return html` ${i === 0 &&
          html`<div class="wd-ps-label">PAYMENT RELEASE — AGAINST PHASES</div>`}
          <div class="wd-ps-release__row">
            <span class="wd-ps-release__dot"></span
            ><span class="wd-ps-release__m"
              >M${m.milestoneNumber || i + 1}</span
            >
            <div class="wd-ps-release__track">
              <div
                class="${`wd-ps-release__bar ${gold ? 'is-gold' : ''}`}"
                ${styleAttr({ width: `${w}%` })}
              >
                ${inside &&
                html`<span>${String(m.title || '').toUpperCase()}</span>`}
              </div>
              ${!inside &&
              html`<span class="wd-ps-release__out"
                >${String(m.title || '').toUpperCase()}</span
              >`}
            </div>
            <span class="wd-ps-release__pct"
              >${pct(m.percentage)}${amount > 0 &&
              html`<b class="wd-ps-amt">${money(amount)}</b>`}</span
            >
          </div>
          ${i === milestones.length - 1 &&
          html`<div class="wd-ps-axis">
            <span>ON SIGNING</span><span>ON HANDOVER</span>
          </div>`}`;
      }),
    ],
  });

  /* Milestone detail */
  if (milestones.length)
    sections.push({
      title: 'Milestone detail',

      headClass: 'wd-ps-head',
      blocks: [
        {
          table: {
            className: 'wd-table--open wd-ps-t',

            cols: ['', 'Milestone', 'Coverage & release trigger', 'Share'],
            template: '10.5mm 33.5mm 1fr 30mm',
            items: [
              ...milestones.map((m, i) => {
                const status = String(m.status || '').toUpperCase();
                const facts = [
                  m.dueDate && `Due ${fmtDate(m.dueDate, 'short')}`,
                  status && status !== 'PENDING' && titleCase(status),
                  status === 'PAID' &&
                    m.paidAt &&
                    `Paid on ${fmtDate(m.paidAt, 'short')}`,
                ].filter(Boolean);
                return {
                  cells: [
                    {
                      text: String(m.milestoneNumber || i + 1).padStart(2, '0'),
                      className: 'wd-ps-t__no',
                    },
                    {
                      text: m.title || 'Milestone',
                      className: 'wd-ps-t__title',
                    },
                    {
                      text: html`${has(m.description) &&
                      html`<span class="wd-ps-t__desc"
                        >${m.description}</span
                      >`}${has(m.releaseTrigger) &&
                      html`<span class="wd-ps-t__trig"
                        >${m.releaseTrigger}</span
                      >`}${facts.length > 0 &&
                      html`<span class="wd-ps-t__facts"
                        >${facts.join(' · ')}</span
                      >`}`,
                    },
                    {
                      text: html`<span class="wd-ps-pct"
                          >${pct(m.percentage)}</span
                        >${shareAmount(m, contract) > 0 &&
                        html`<b class="wd-ps-amt"
                          >${money(shareAmount(m, contract))}</b
                        >`}`,
                      className: 'wd-ps-t__share',
                    },
                  ],
                };
              }),
              {
                cells: [
                  '',
                  { text: 'TOTAL CONTRACT VALUE', className: 'wd-ps-t__total' },
                  '',
                  {
                    text: html`<span class="wd-ps-pct">${pct(totalPct)}</span
                      >${contract > 0 &&
                      html`<b class="wd-ps-amt">${money(contract)}</b>`}`,
                    className: 'wd-ps-t__share wd-ps-t__share--total',
                  },
                ],
              },
            ],
          },
        },
        {
          keep: html`<div class="wd-ps-sum">
            <div>
              <span>CONTRACT VALUE</span><b>${money(contract) || '—'}</b>
            </div>
            <div>
              <span
                >GST
                @${has(schedule.gstRate) ? pct(schedule.gstRate) : '—'}</span
              ><b>${gst > 0 ? money(gst) : 'EXTRA AS APPLICABLE'}</b>
            </div>
            <div><span>TOTAL PAYABLE</span><b>${money(payable) || '—'}</b></div>
          </div>`,
        },
      ],
    });

  /* Terms & Conditions + acceptance */
  const architect =
    schedule.project?.team_members?.find((m) =>
      /principal/i.test(m.role_label || ''),
    )?.user?.name ||
    schedule.project?.team_members?.find((m) => m.is_primary)?.user?.name;
  sections.push({
    title: 'Terms & Conditions',

    headClass: 'wd-ps-head',
    blocks: [
      ...terms.map(
        (t, i) =>
          html`<div class="${`wd-ps-term ${i % 2 ? 'is-alt' : ''}`}">
            <span class="wd-ps-term__n">${String(i + 1).padStart(2, '0')}</span>
            <div>
              ${t.title &&
              html`<div class="wd-ps-term__t">${t.title}</div>`}${t.body &&
              html`<div class="wd-ps-term__b">${t.body}</div>`}
            </div>
          </div>`,
      ),
      html`<div class="wd-ps-acc">
        <p>
          The Client confirms having read and accepted the milestones,
          percentages and terms set out in this schedule, which forms an
          integral part of the Plan of Action and the signed Agreement for this
          project.
        </p>
      </div>`,
      html`<div class="wd-ps-sign">
        ${signature({
          label: 'For Rippotai',
          image: signer?.signature,
          lines: [
            'Authorised Signatory',
            {
              label: 'Name ·',
              value: signer?.signature ? signer.signerName : architect,
            },
            { label: 'Date ·', value: '' },
          ],
        })}${signature({
          label: 'Accepted by the client',
          lines: [
            'Client Signature',
            {
              label: 'Name ·',
              value: schedule.acceptedByClient
                ? schedule.project?.client?.name
                : '',
            },
            {
              label: 'Date ·',
              value: schedule.acceptedAt ? fmtDate(schedule.acceptedAt) : '',
            },
          ],
        })}
      </div>`,
    ],
  });
  return sections;
}
