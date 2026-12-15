import { safeVideoLinks } from '@/common/video-links';
import { has, fmtDate } from '@/common/document-pdf/format';
import { html, styleAttr, isInlineImage } from '@/common/document-pdf/html';
import {
  fields,
  subheading,
  answer,
  intro,
  ruledLines,
} from '@/common/document-pdf/word-html';
import {
  resolveSite,
  projectTypeAnswer,
  siteConditionAnswer,
} from '@/common/document-pdf/site-options';
import type { WordSection } from '@/common/document-pdf/word-types';
import type { SiteReccePhoto } from '../models/site-recce-photo.model';
import type { ReccePdfRecord } from './types';
import { roomMeasurements, num } from './measurements';

function recceImage({ src, alt }: { src?: string | null; alt: string }) {
  return isInlineImage(src)
    ? html`<img src="${src}" alt="${alt}" />`
    : html`<span role="img" aria-label="${alt}">Image unavailable</span>`;
}

function roomTypeLabel(value?: string | null) {
  return value
    ? ROOM_TYPE[value] ||
        value
          .toLowerCase()
          .replaceAll('_', ' ')
          .replace(/^\w/, (c) => c.toUpperCase())
    : '';
}

const ROOM_TYPE = {
  LIVING_DINING: 'Living / dining',
  MASTER_BEDROOM: 'Master bedroom',
  BEDROOM: 'Bedroom',
  KITCHEN: 'Kitchen',
  BATHROOM: 'Bathroom',
  BALCONY: 'Balcony',
  OTHER: 'Other',
};

const sqft = (v: unknown) =>
  has(v) && Number(v) > 0 ? `${num(v, 0)} sq ft` : '';

// 03.1 — fixed guidance table of the template.
const CAPTURE = [
  [
    'Living & Dining',
    'Every wall, the ceiling, the floor, and each window and door.',
  ],
  ['Bedrooms', 'Every wall, the ceiling, the floor, and the window.'],
  [
    'Kitchen',
    'Every wall, plus a close-up of every existing plumbing point and every existing electrical point.',
  ],
  [
    'Bathroom',
    'Every wall, plus a close-up of the floor drain and the ventilation point.',
  ],
  [
    'Balcony',
    'Every wall, the railing, the floor drain, and the view looking out.',
  ],
];

const STEPS = [
  'For every photo you take in a room, use one row on that room’s sheet.',
  'Paste or insert a copy of the room’s layout into the left box of that row.',
  'On that layout, mark one dot where you were standing, and draw one arrow from the dot showing exactly which way the camera was pointed.',
  'Paste the matching photo into the right box of the same row.',
  'Move to the next row for your next photo. Do not put more than one arrow on a single layout copy — a layout with two arrows does not say which photo is which.',
];

/** One SHOT row: room layout (with the marked position) left, matching photo right. */
function shotRow({ photo, index }: { photo: SiteReccePhoto; index: number }) {
  const n = photo?.shot_number ?? index + 1;
  const where = [
    has(photo.standing_position) &&
      (['Stood at', photo.standing_position] as const),
    has(photo.camera_direction) &&
      (['Camera faced', photo.camera_direction] as const),
  ].filter((entry) => entry !== false);
  return html`<div class="wd-sr-shot">
    <div>
      <div class="wd-sr-paste__head">Shot ${n} — room layout</div>
      <div class="wd-sr-paste__hint">
        Mark ONE dot where you stood, and ONE arrow showing the exact direction
        the camera faced.
      </div>
      ${has(photo?.layout_image_url) &&
      html`<div class="wd-sr-shot__img">
        ${recceImage({ src: photo.layout_image_url, alt: `Shot ${n} layout` })}
      </div>`}${(where.length > 0 || has(photo?.notes)) &&
      html`<div class="wd-sr-shot__meta">
        ${where.map(([k, v]) => html`<div><b>${k}</b>${v}</div>`)}${has(
          photo?.notes,
        ) && html`<div>${photo.notes}</div>`}
      </div>`}
    </div>
    <div>
      <div class="wd-sr-shot__photo-head">PHOTO ${n}</div>
      ${(has(photo?.photo_url) || has(photo?.marking_image_url)) &&
      html`<div class="wd-sr-shot__photo-content">
        ${has(photo?.photo_url) &&
        html`<div class="wd-sr-shot__img">
          ${recceImage({ src: photo.photo_url, alt: `Photo ${n}` })}
        </div>`}${has(photo?.marking_image_url) &&
        html`<div class="wd-sr-shot__marking">
          ${recceImage({
            src: photo.marking_image_url,
            alt: `Shot ${n} marking`,
          })}
        </div>`}
      </div>`}
    </div>
  </div>`;
}

export function buildRecceSections(
  recce: ReccePdfRecord,
  howTo1: string,
  howTo2: string,
): WordSection[] {
  const project = recce.project;
  const rooms = [...(recce.rooms ?? [])].sort(
    (a, b) => a.sort_order - b.sort_order,
  );
  const site = resolveSite({
    category: recce.project_type,
    projectTypeName: project?.project_type?.name,
    siteType: recce.site_type,
    siteTypeOther: recce.site_type_other,
    siteCondition: recce.site_condition,
    siteConditionCategory: recce.site_condition_category,
    siteConditionOther: recce.site_condition_other,
  });
  const liftAvailable = recce.lift_available as boolean | number | null;
  const lift =
    liftAvailable === true || liftAvailable === 1
      ? ['Y', recce.lift_size].filter(has).join(' · ')
      : liftAvailable === false || liftAvailable === 0
        ? 'N'
        : '';
  const sections: WordSection[] = [];

  /* 01 — Project & Site Details */
  sections.push({
    title: 'Project & Site Details',
    no: '01',
    blocks: [
      html`<div>
        ${fields({
          omitEmpty: true,
          items: [
            {
              label: 'Project name',
              value: project?.name || recce.project_name,
            },
            { label: 'Client name', value: recce.client_name },
          ],
        })}${fields({
          omitEmpty: true,
          cols: 1,
          items: [
            {
              label: 'Site address',
              value: recce.site_address || project?.site_location,
            },
          ],
        })}${fields({
          omitEmpty: true,
          cols: 3,
          items: [
            { label: 'Date of recce', value: fmtDate(recce.recce_date) },
            { label: 'Site engineer', value: recce.site_engineer?.name },
            { label: 'Accompanied by', value: recce.accompanied_by },
            { label: 'Unit / floor no.', value: recce.unit_floor_no },
            {
              label: 'Carpet area (approx. sq ft)',
              value: sqft(recce.carpet_area_sqft),
            },
            {
              label: 'No. of rooms',
              value: has(recce.number_of_rooms)
                ? String(recce.number_of_rooms)
                : '',
            },
            {
              label: 'Build up area (approx. sq ft)',
              value: sqft(recce.built_up_area_sqft),
            },
            {
              label: 'No. of floors',
              value: has(recce.number_of_floors)
                ? String(recce.number_of_floors)
                : '',
            },
          ],
        })}
      </div>`,
      has(projectTypeAnswer(site)) &&
        html`<div>
          ${subheading({
            className: 'wd-sub--lg',
            children: html`Project type &amp; site type`,
          })}${answer({
            value: projectTypeAnswer(site),
            style: { marginBottom: '8mm' },
          })}
        </div>`,
      has(siteConditionAnswer(site)) &&
        html`<div>
          ${subheading({
            className: 'wd-sub--lg',
            children: html`Site condition`,
          })}${answer({
            value: siteConditionAnswer(site),
            style: { marginBottom: '8mm' },
          })}
        </div>`,
      [lift, recce.staircase_width, recce.material_entry_point].some(has) &&
        html`<div${styleAttr({ marginTop: '13mm' })}>${subheading({ children: html`Access for material &amp; labour` })}${fields(
          {
            omitEmpty: true,
            cols: 3,
            items: [
              { label: 'Lift available (Y/N) & size', value: lift },
              { label: 'Staircase width', value: recce.staircase_width },
              {
                label: 'Material entry point',
                value: recce.material_entry_point,
              },
            ],
          },
        )}</div>`,
      [
        recce.water_connection,
        recce.power_load_available,
        recce.drainage_point_location,
      ].some(has) &&
        html`<div>
          ${subheading({
            children: html`Utilities available on site`,
          })}${fields({
            omitEmpty: true,
            cols: 3,
            items: [
              { label: 'Water connection', value: recce.water_connection },
              {
                label: 'Power load available',
                value: recce.power_load_available,
              },
              {
                label: 'Drainage point location',
                value: recce.drainage_point_location,
              },
            ],
          })}
        </div>`,
      [
        recce.working_hours_allowed,
        recce.material_movement_rule,
        recce.society_rwa_restrictions,
      ].some(has) &&
        html`<div>
          ${subheading({ children: html`Society / RWA restrictions` })}${fields(
            {
              omitEmpty: true,
              cols: 3,
              items: [
                {
                  label: 'Working hours allowed',
                  value: recce.working_hours_allowed,
                },
                {
                  label: 'Material movement rule',
                  value: recce.material_movement_rule,
                },
                ...(has(recce.society_rwa_restrictions)
                  ? [
                      {
                        label: 'Other restrictions',
                        value: recce.society_rwa_restrictions,
                      },
                    ]
                  : []),
              ],
            },
          )}
        </div>`,
      has(recce.existing_condition) && {
        newPage: true,
        node: html`<div>
          ${subheading({
            children: html`Existing condition — note anything found`,
          })}${intro({
            style: { margin: '-4.4mm 0 0' },
            children: html`Seepage, cracks, prior alterations, damage — record
            before any work touches the site.`,
          })}${ruledLines({
            value: recce.existing_condition,
            count: 3,
            lineHeight: 11.7,
            charsPerLine: 110,
            style: { marginTop: '-3.3mm' },
          })}
        </div>`,
      },
    ],
  });

  /* 02 — Room-Wise Measurements (continues on the same page, as in the template) */
  const measured = rooms.filter((r) => has(r.room_name));
  sections.push({
    title: 'Room-Wise Measurements',
    no: '02',
    newPage: false,
    blocks: [
      measured.length > 0 && {
        table: {
          className: 'wd-table--open wd-sr-table',

          cols: [
            'Room',
            'Length',
            'Width',
            'Height',
            'Existing flooring / ceiling / notes',
          ],
          template: '37.9mm 20.9mm 20.9mm 20.9mm 1fr',
          items: measured.map((r) => {
            const d = roomMeasurements(r);
            const type =
              r.room_type === 'OTHER'
                ? r.room_type_other
                : roomTypeLabel(r.room_type);
            return {
              cells: [
                {
                  text: r.room_name,
                  sub: [
                    type,
                    has(r.room_number) && `No. ${r.room_number}`,
                    has(d.area) && `${num(d.area, 2)} sq ft`,
                  ]
                    .filter(Boolean)
                    .join(' · '),
                },
                d.length,
                d.width,
                d.height,
                [
                  r.existing_flooring && `Flooring: ${r.existing_flooring}`,
                  r.existing_ceiling && `Ceiling: ${r.existing_ceiling}`,
                  r.notes,
                ]
                  .filter(has)
                  .join('\n'),
              ],
            };
          }),
        },
      },
    ],
  });

  /* 03 — How to Document the Layout & Photos (fixed guidance page) */
  sections.push({
    title: 'How to Document the Layout & Photos',
    no: '03',
    blocks: [
      html`<div>
        <p class="wd-sr-lead">
          One photo. One arrow. One copy of the layout. That is the whole method
          — repeated as many times as you took photos in that room.
        </p>
        <div class="wd-sr-figure">
          <img
            src="${howTo1}"
            alt="Mark where you stood; paste that photo next to it"
          />
        </div>
        <div class="wd-sr-figure">
          <img src="${howTo2}" alt="Same room, four photos" />
        </div>
        <p class="wd-sr-mark">
          *MARK DIRECTION ON EACH LAYOUR (NORTH, EAST, SOUTH AND WEST)
        </p>
        <div class="wd-sr-steps">
          <div class="wd-sr-steps__head">HOW TO FILL PART 2, STEP BY STEP</div>
          <ol>
            ${STEPS.map((t, i) => html`<li><span>${i + 1}.</span>${t}</li>`)}
          </ol>
        </div>
      </div>`,
    ],
  });

  /* 03.1 — What to Make Sure You Capture, Room by Room */
  sections.push({
    title: 'What to Make Sure You Capture, Room by Room',
    no: '03.1',

    blocks: [
      {
        table: {
          className: 'wd-table--open wd-sr-capture',
          keepWhole: true,
          cols: ['Room', 'Make sure one photo each covers'],
          template: '43.7mm 1fr',
          items: CAPTURE.map(([room, what]) => ({ cells: [room, what] })),
        },
      },
      html`<div${styleAttr({ marginTop: '9mm' })}><div class="wd-goldrule"${styleAttr({ borderBottomWidth: '1.5pt', marginBottom: '6.6mm' })}></div><p class="wd-sr-lead">A close-up of a plumbing or electrical point still gets its own row — mark where you stood and which way you pointed the camera, exactly like any other shot.</p></div>`,
    ],
  });

  /* 04 — Layout & Photo Sheets */
  const layouts = [
    ...(recce.floor_layouts || []),
    ...(recce.existing_site_layouts || []),
  ]
    .map((l) => (typeof l === 'string' ? l : l?.url || l?.file_url))
    .filter(has);
  const blocks: WordSection['blocks'] = layouts.map(
    (url, index) =>
      html`${index === 0 && html`<div class="wd-sr-label">FLOOR LAYOUT</div>`}
        <div class="wd-sr-paste">
          <div class="wd-sr-paste__head">Floor layout</div>
          ${recceImage({ src: url, alt: 'Floor layout ' + (index + 1) })}
        </div>`,
  );
  rooms.forEach((room, ri) => {
    const photos = [...(room.photos ?? [])]
      .sort((a, b) => a.shot_number - b.shot_number)
      .filter((p) =>
        [
          p.photo_url,
          p.layout_image_url,
          p.marking_image_url,
          p.standing_position,
          p.camera_direction,
          p.notes,
        ].some(has),
      );
    const d = roomMeasurements(room);
    const type =
      room.room_type === 'OTHER'
        ? room.room_type_other
        : roomTypeLabel(room.room_type);
    const head = html`<div>
      ${ri === 0 &&
      html`<p class="wd-sr-lead" ${styleAttr({ marginBottom: '4mm' })}>
        One block per room. Each row is one photo and its matching layout arrow.
      </p>`}
      <h3 class="wd-sr-room">ROOM ${ri + 1}</h3>
      <p class="wd-sr-room__note">
        ${[room.room_name, type, [d.length, d.width].filter(has).join(' × ')]
          .filter(has)
          .join(' — ')}
      </p>
    </div>`;
    photos.forEach((p, i) =>
      blocks.push({
        newPage: i === 0,
        node: html`<div>
          ${i === 0 && head}${shotRow({ photo: p, index: i })}
        </div>`,
      }),
    );
  });
  sections.push({ title: 'Layout & Photo Sheets', no: '04', blocks });

  const videos = safeVideoLinks(recce.video_links);
  if (videos.length) {
    sections.push({
      title: 'Video links',
      no: '05',
      blocks: videos.map((url, index) => ({
        newPage: false,
        node: html`<p><a href="${url}" style="color:#1259aa;text-decoration:underline">Watch video ${index + 1}</a></p>`,
      })),
    });
  }
  return sections;
}
