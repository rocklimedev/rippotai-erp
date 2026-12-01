import { has, fmtDate } from '@/common/document-pdf/format';
import { html, styleAttr } from '@/common/document-pdf/html';
import {
  resolveSite,
  projectTypeAnswer,
  siteConditionAnswer,
} from '@/common/document-pdf/site-options';
import {
  subheading,
  filledValue,
  fields,
  answer,
  checkedAnswers,
} from '@/common/document-pdf/word-html';
import type { WordSection } from '@/common/document-pdf/word-types';
import type { ScopeItem } from '../models/scope-item.model';
import type { ScopeCategory } from '../models/scope-category.model';
import type { ScopeBrief, ScopeRecord } from './types';
import { signature } from '@/common/document-pdf/signature';

type Space = { id: string; name: string; sortOrder?: number };

// 02 Work Type — template order (two columns).
const WORK_TYPES = [
  ['CONSULTANCY', 'Consultancy'],
  ['TURNKEY', 'Turnkey'],
  ['BUILDER_FINANCE', 'Builder Finance'],
  ['PMC', 'PMC Work'],
];
const SERVICES = [
  ['ARCHITECTURE_DESIGN', 'Architecture Design'],
  ['INTERIOR_DESIGN', 'Interior design'],
  ['EXECUTION', 'Execution'],
  ['LABOUR_WORK', 'Labour Work'],
  ['LANDSCAPE_DESIGN', 'Landscape Design'],
  ['MATERIAL_PROCUREMENT', 'Material Procurement'],
];

// MATERIAL PROCUREMENT — the template's two columns, in print order.
type ProcurementOption = [
  label: string,
  category: string | null,
  level?: number,
  gapBefore?: boolean,
];
const PROC_ARCH: ProcurementOption[] = [
  ['Civil – Building Material', 'CIVIL_BUILDING_MATERIAL'],
  ['Cement', null, 1],
  ['Reinforcement', null, 1],
  ['Rodi', null, 1],
  ['Dust', null, 1],
  ['Pathar', null, 1],
  ['Metal Work', 'METAL_WORK'],
  ['AC piping & drainage', 'AC_PIPING_DRAINAGE'],
  ['Electrical', 'ELECTRICAL'],
  ['Plumbing', 'PLUMBING'],
  ['Networking', 'NETWORKING'],
  ['Tiles', 'TILES', 0, true],
  ['Sanitary', 'SANITARY'],
  ['CP fittings', 'CP_FITTINGS'],
  ['Chemicals & Adhesives', 'CHEMICALS_ADHESIVES'],
  ['Stone', 'STONE', 0, true],
  ['Marble', 'MARBLE', 1],
  ['Granite', 'GRANITE', 1],
  ['Kota', null, 1],
  ['Doors', 'DOORS'],
  ['Windows', null],
  ['Chaukhats', 'CHAUKHATS'],
  ['Hardware', 'HARDWARE'],
  ['Glass', null],
  ['Ply & Wood', 'PLY_WOOD'],
  ['Paints and Polishes', 'PAINTS_POLISHES'],
  ['Façade Work', 'FACADE_WORK'],
  ['FRP', 'FRP', 1],
  ['Metal', 'FACADE_METAL', 1],
  ['Micro concrete', 'MICRO_CONCRETE', 1],
  ['Tiles', 'FACADE_TILES', 1],
  ['Landscape & paving', null],
];
const PROC_INT: ProcurementOption[] = [
  ['Civil – Building Material (Rodi, Pather etc)', 'CIVIL_BUILDING_MATERIAL'],
  ['Metal Work', 'METAL_WORK'],
  ['AC piping & drainage', 'AC_PIPING_DRAINAGE'],
  ['Electrical', 'ELECTRICAL'],
  ['Plumbing', 'PLUMBING'],
  ['Networking', 'NETWORKING'],
  ['Tiles', 'TILES', 0, true],
  ['Sanitary', 'SANITARY'],
  ['CP fittings', 'CP_FITTINGS'],
  ['Chemicals & Adhesives', 'CHEMICALS_ADHESIVES'],
  ['Stone', 'STONE', 0, true],
  ['Marble', 'MARBLE', 1],
  ['Granite', 'GRANITE', 1],
  ['Doors', 'DOORS'],
  ['Chaukhats', 'CHAUKHATS'],
  ['Hardware', 'HARDWARE'],
  ['Ply & Wood', 'PLY_WOOD'],
  ['Paints and Polishes', 'PAINTS_POLISHES'],
  ['Façade Work', 'FACADE_WORK'],
  ['FRP', 'FRP', 1],
  ['Metal', 'FACADE_METAL', 1],
  ['Micro concrete', 'MICRO_CONCRETE', 1],
  ['Tiles', 'FACADE_TILES', 1],
];

const sortSpace = (a?: Space, b?: Space) =>
  (a?.sortOrder ?? 0) - (b?.sortOrder ?? 0);

function ruledTextBlocks(
  value: string | null,
  heading: ReturnType<typeof subheading>,
  lineHeight: number,
) {
  const lines = (value ?? '').split(/\r\n?|\n/).flatMap(
    (line) =>
      // Bound each block even when a user pastes a long paragraph without newlines.
      line.match(/.{1,400}(?:\s|$)|.{1,400}/gu) ?? [''],
  );
  while (lines.length < 3) lines.push('');
  return lines.map(
    (line, index) =>
      html`${index === 0 && heading}
        <div
          class="wd-sow-ruled"
          ${styleAttr({ '--wd-line': lineHeight + 'mm' })}
        >
          <div class="wd-lines__text">${line || '\u00a0'}</div>
        </div>`,
  );
}

/**
 * sow: the scope of work. brief: the project's latest Client Brief (project type, site, services
 * and material procurement are captured there; the SOW template repeats them).
 */
export function buildSowSections(
  sow: ScopeRecord,
  brief: ScopeBrief | null,
  signer?: { image?: string | null; name?: string },
): WordSection[] {
  const project = sow.project;
  const client = project?.client;
  // Canonical project site area (autofill), converted to sq ft for the document.
  const sqft = (
    area: number | null | undefined,
    unit: string | null | undefined,
  ) => {
    const factor: number | undefined = { SQ_FT: 1, GAJ: 9 }[unit || 'SQ_FT'];
    return has(area) && factor ? Number(area) * factor : null;
  };
  const areaSqft = has(project?.total_area_sqft)
    ? project?.total_area_sqft
    : (sqft(project?.site_area, project?.site_area_unit) ??
      sqft(brief?.siteArea, brief?.siteAreaUnit));
  const site = resolveSite({
    category: brief?.projectCategory,
    projectTypeName: brief?.projectType?.name || project?.project_type?.name,
    siteType: brief?.siteType,
    siteTypeOther: brief?.siteTypeOther,
    siteCondition: brief?.siteCondition,
    siteConditionOther: brief?.siteConditionOther,
  });
  const services = new Set<string>(
    (brief?.services || []).map((x) => x.serviceType),
  );
  const procurement = new Set<string>(
    (brief?.procurementCategories || []).map((x) => x.category),
  );
  const procOther = (brief?.procurementCategories || [])
    .filter((x) => x.category === 'OTHER')
    .map((x) => x.otherDescription)
    .filter(has)
    .join(', ');
  // Brief procurement is not split architecture / interior: tick it in the column of the design
  // service the client asked for (interior when interior design is in scope).
  const procCol =
    services.has('INTERIOR_DESIGN') && !services.has('ARCHITECTURE_DESIGN')
      ? 'int'
      : 'arch';
  // Only the chosen materials, under the design column the client asked for.
  const picked = (procCol === 'arch' ? PROC_ARCH : PROC_INT)
    .filter(([, category]) => category && procurement.has(category))
    .map(([label]) => label);
  const procurementLabel = procCol === 'arch' ? 'Architecture' : 'Interior';
  const procLines = [
    picked.length ? procurementLabel + ': ' + picked.join(', ') : '',
    procOther ? 'Other: ' + procOther : '',
  ].filter(has);

  const sections: WordSection[] = [];

  /* 01 — Project details */
  sections.push({
    title: 'Project details',
    no: '01',
    blocks: [
      fields({
        omitEmpty: true,
        cols: 2,
        style: { gridTemplateColumns: '81.8mm 1fr' },
        items: [
          { label: 'Project name', value: project?.name },
          { label: 'Client name', value: client?.name },
          {
            label: 'Site address',
            value: project?.site_location || brief?.siteAddress,
          },
          {
            label: 'Total area (sq ft)',
            value: has(areaSqft)
              ? Number(areaSqft).toLocaleString('en-IN')
              : '',
          },
          { label: 'Prepared by', value: sow.preparedByUser?.name },
          { label: 'Date', value: fmtDate(sow.createdAt) },
          { label: 'Reviewed by', value: sow.reviewedByUser?.name },
          {
            label: 'Version',
            value: has(sow.version) ? String(sow.version) : '',
          },
        ],
      }),
      has(projectTypeAnswer(site)) &&
        html`<div>
          ${subheading({
            style: { marginTop: '17mm' },
            children: html`Project type &amp; site type`,
          })}${answer({
            value: projectTypeAnswer(site),
            style: { marginBottom: '8mm' },
          })}
        </div>`,
      has(siteConditionAnswer(site)) &&
        html`<div>
          ${subheading({ children: html`Site condition` })}${answer({
            value: siteConditionAnswer(site),
            style: { marginBottom: '8mm' },
          })}
        </div>`,
    ],
  });

  /* 02 — Work Type */
  const hasWorkType = WORK_TYPES.some(([mode]) => sow.projectMode === mode);
  const hasServices =
    SERVICES.some(([type]) => services.has(type)) || has(brief?.servicesOther);
  sections.push({
    title: 'Work Type',
    no: '02',
    headClass: 'wd-sec--plain',
    blocks: [
      hasWorkType &&
        html`<div class="wd-sow-sage">
          ${checkedAnswers({
            style: { marginBottom: hasServices ? '26mm' : '8mm' },
            items: WORK_TYPES.map(([v, label]) => ({
              label,
              checked: sow.projectMode === v,
            })),
          })}
        </div>`,
      hasServices &&
        html`<div class="wd-sow-sage">
          ${subheading({ children: html`Services required` })}${checkedAnswers({
            items: [
              ...SERVICES.map(([v, label]) => ({
                label,
                checked: services.has(v),
              })),
              ...(has(brief?.servicesOther)
                ? [
                    {
                      label: 'Other',
                      other: true,
                      value: brief?.servicesOther,
                      checked: true,
                    },
                  ]
                : []),
            ],
          })}
        </div>`,
      procLines.length > 0 &&
        html`<div class="wd-sow-sage">
          ${subheading({
            style: { marginTop: '5.6mm' },
            children: html`Material procurement`,
          })}${answer({ value: procLines, style: { marginBottom: '8mm' } })}
        </div>`,
    ],
  });

  /* Scope summary + specific exclusions (unnumbered page of section 02 in the template) */
  const items = (sow.items || []).filter(
    (i) =>
      i.scopeCategory && (has(i.scopeOfWork) || i.isExcluded || has(i.notes)),
  );
  const spaces = new Map<
    string,
    { space: Space; inc: ScopeCategory[]; exc: ScopeCategory[] }
  >();
  items.forEach((i) => {
    const sp = i.projectSpace || {
      id: 'general',
      name: 'General',
      sortOrder: 1e9,
    };
    const group = spaces.get(sp.id) ?? { space: sp, inc: [], exc: [] };
    (i.isExcluded ? group.exc : group.inc).push(i.scopeCategory);
    spaces.set(sp.id, group);
  });
  const catSort = (a: ScopeCategory, b: ScopeCategory) =>
    (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
  const names = (list: ScopeCategory[]) =>
    [...new Map(list.map((c) => [c.id, c])).values()]
      .sort(catSort)
      .map((c) => c.name);
  const summaryRows = [...spaces.values()]
    .sort((a, b) => sortSpace(a.space, b.space))
    .map(({ space, inc, exc }) => ({
      cells: [
        space.name,
        {
          text: names(inc).join(', '),
          sub: exc.length ? `Not included: ${names(exc).join(', ')}` : '',
        },
      ],
    }));
  sections.push({
    title: null,
    newPage: true,
    blocks: [
      (has(sow.scopeSummary) || summaryRows.length > 0) &&
        html`<div>
          ${subheading({
            className: 'wd-sow-sub--grey',
            children: html`Scope summary`,
          })}${has(sow.scopeSummary) &&
          filledValue({
            style: { margin: '-4mm 0 4mm' },
            children: sow.scopeSummary,
          })}
        </div>`,
      summaryRows.length > 0 && {
        table: {
          className: 'wd-table--open wd-sow-sum',
          cols: ['Space', 'Scope of work'],
          template: '45.9mm 1fr',
          items: summaryRows,
        },
      },
      ...(has(sow.specificExclusions)
        ? ruledTextBlocks(
            sow.specificExclusions,
            subheading({
              className: 'wd-sow-sub--grey',
              style: { marginTop: '20mm', marginBottom: 0, fontSize: '9.5pt' },
              children: html`Specific exclusions agreed`,
            }),
            14.6,
          )
        : []),
    ],
  });

  /* 03 — Area-wise scope matrix */
  const cats = new Map<string, { cat: ScopeCategory; items: ScopeItem[] }>();
  items.forEach((i) => {
    const c = i.scopeCategory;
    if (!cats.has(c.id)) cats.set(c.id, { cat: c, items: [] });
    cats.get(c.id)!.items.push(i);
  });
  const catList = [...cats.values()].sort((a, b) => catSort(a.cat, b.cat));
  sections.push({
    title: 'Area-wise scope matrix',
    no: '03',
    headClass: 'wd-sec--plain',
    blocks: catList.map(({ cat, items: list }, ci) => ({
      table: {
        className: 'wd-table--open wd-sow-mx',
        headNode: html`<div
          class="wd-sow-mx__cat"
          ${styleAttr(ci ? { marginTop: '14mm' } : undefined)}
        >
          ${cat.name}
        </div>`,
        cols: ['Space', 'Scope of work'],
        template: '45.9mm 1fr',
        items: [...list]
          .sort(
            (a, b) =>
              sortSpace(a.projectSpace, b.projectSpace) ||
              (a.sortOrder ?? 0) - (b.sortOrder ?? 0),
          )
          .map((i) => ({
            cells: [
              {
                text: i.projectSpace?.name || 'General',
                className: 'wd-sow-mx__space',
              },
              {
                text: html`${i.scopeOfWork}${i.isExcluded &&
                html`<b> · Not included</b>`}`,
                sub: i.notes,
              },
            ],
          })),
      },
    })),
  });

  /* 04 — Acceptance */
  sections.push({
    title: 'Acceptance',
    no: '04',
    headClass: 'wd-sec--plain',
    blocks: [
      ...ruledTextBlocks(
        sow.notes,
        subheading({
          rule: 'none',
          className: 'wd-sow-notes',
          children: html`Notes`,
        }),
        13,
      ),
      html`<div class="wd-sow-acc__sign">
        ${signature({
          label: 'For Rippotai',
          image: signer?.image,
          lines: [
            'Authorised Signatory',
            {
              label: 'Name -',
              value: signer?.image
                ? signer.name
                : sow.reviewedByUser?.name || sow.preparedByUser?.name,
            },
            { label: 'Date -', value: '' },
          ],
        })}${signature({
          label: 'Accepted by the client',
          lines: [
            'Client Signature',
            {
              label: 'Name -',
              value: sow.clientSignatureName || sow.acceptedByUser?.name,
            },
            {
              label: 'Date -',
              value: fmtDate(sow.clientSignatureDate || sow.acceptedAt),
            },
          ],
        })}
      </div>`,
    ],
  });
  return sections;
}
