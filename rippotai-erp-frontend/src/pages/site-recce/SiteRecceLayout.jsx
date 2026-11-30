import { useMemo } from 'react';
import PrintDocumentLayout from '@/components/print-document/PrintDocumentLayout';
import { has, fmtDate, num, labelOf, bySort } from '@/components/print-document/format';
import { WSub, WIntro, WFields, WLines } from '@/components/print-document/word';
import { roomFeetInchesDraft } from '@/hooks/site-recce-form-helpers';
import { resolveSite, projectTypeAnswer, siteConditionAnswer } from '@/components/brief-document/site-options';
import { ProjectTypeGrid, SiteConditionGrid } from '@/components/brief-document/SiteOptionGrids';
import howTo1 from '@/assets/brand/word/recce-how-to-1.jpg';
import howTo2 from '@/assets/brand/word/recce-how-to-2.jpg';
import './site-recce-document.css';

const ROOM_TYPE = {
  LIVING_DINING: 'Living / dining',
  MASTER_BEDROOM: 'Master bedroom',
  BEDROOM: 'Bedroom',
  KITCHEN: 'Kitchen',
  BATHROOM: 'Bathroom',
  BALCONY: 'Balcony',
  OTHER: 'Other',
};

const sqft = (v) => (has(v) && Number(v) > 0 ? `${num(v, 0)} sq ft` : '');

// 03.1 — fixed guidance table of the template.
const CAPTURE = [
  ['Living & Dining', 'Every wall, the ceiling, the floor, and each window and door.'],
  ['Bedrooms', 'Every wall, the ceiling, the floor, and the window.'],
  [
    'Kitchen',
    'Every wall, plus a close-up of every existing plumbing point and every existing electrical point.',
  ],
  ['Bathroom', 'Every wall, plus a close-up of the floor drain and the ventilation point.'],
  ['Balcony', 'Every wall, the railing, the floor drain, and the view looking out.'],
];

const STEPS = [
  'For every photo you take in a room, use one row on that room’s sheet.',
  'Paste or insert a copy of the room’s layout into the left box of that row.',
  'On that layout, mark one dot where you were standing, and draw one arrow from the dot showing exactly which way the camera was pointed.',
  'Paste the matching photo into the right box of the same row.',
  'Move to the next row for your next photo. Do not put more than one arrow on a single layout copy — a layout with two arrows does not say which photo is which.',
];

/** One SHOT row: room layout (with the marked position) left, matching photo right. */
function ShotRow({ photo, index, Image }) {
  const n = photo?.shot_number ?? index + 1;
  const where = [
    has(photo?.standing_position) && ['Stood at', photo.standing_position],
    has(photo?.camera_direction) && ['Camera faced', photo.camera_direction],
  ].filter(Boolean);
  return (
    <div className="wd-sr-shot">
      <div>
        <div className="wd-sr-paste__head">Shot {n} — room layout</div>
        <div className="wd-sr-paste__hint">
          Mark ONE dot where you stood, and ONE arrow showing the exact direction the camera faced.
        </div>
        {has(photo?.layout_image_url) && (
          <div className="wd-sr-shot__img">
            <Image src={photo.layout_image_url} alt={`Shot ${n} layout`} />
          </div>
        )}
        {(where.length > 0 || has(photo?.notes)) && (
          <div className="wd-sr-shot__meta">
            {where.map(([k, v]) => (
              <div key={k}>
                <b>{k}</b>
                {v}
              </div>
            ))}
            {has(photo?.notes) && <div>{photo.notes}</div>}
          </div>
        )}
      </div>
      <div>
        <div className="wd-sr-shot__photo-head">PHOTO {n}</div>
        {(has(photo?.photo_url) || has(photo?.marking_image_url)) && (
          <div className="wd-sr-shot__photo-content">
            {has(photo?.photo_url) && (
              <div className="wd-sr-shot__img">
                <Image src={photo.photo_url} alt={`Photo ${n}`} />
              </div>
            )}
            {has(photo?.marking_image_url) && (
              <div className="wd-sr-shot__marking">
                <Image src={photo.marking_image_url} alt={`Shot ${n} marking`} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function buildRecceSections(recce, Image) {
  const project = recce.project || {};
  const rooms = bySort(recce.rooms, 'sort_order');
  const site = resolveSite({
    category: recce.project_type,
    projectTypeName: project.project_type?.name,
    siteType: recce.site_type,
    siteTypeOther: recce.site_type_other,
    siteCondition: recce.site_condition,
    siteConditionCategory: recce.site_condition_category,
    siteConditionOther: recce.site_condition_other,
  });
  const lift =
    recce.lift_available === true || recce.lift_available === 1
      ? ['Y', recce.lift_size].filter(has).join(' · ')
      : recce.lift_available === false || recce.lift_available === 0
        ? 'N'
        : '';
  const sections = [];

  /* 01 — Project & Site Details */
  sections.push({
    title: 'Project & Site Details',
    blocks: [
      <div key="f">
        <WFields
          omitEmpty
          items={[
            { label: 'Project name', value: project.name || recce.project_name },
            { label: 'Client name', value: recce.client_name },
          ]}
        />
        <WFields
          omitEmpty
          cols={1}
          items={[{ label: 'Site address', value: recce.site_address || project.site_location }]}
        />
        <WFields
          omitEmpty
          cols={3}
          items={[
            { label: 'Date of recce', value: fmtDate(recce.recce_date) },
            { label: 'Site engineer', value: recce.site_engineer?.name },
            { label: 'Accompanied by', value: recce.accompanied_by },
            { label: 'Unit / floor no.', value: recce.unit_floor_no },
            { label: 'Carpet area (approx. sq ft)', value: sqft(recce.carpet_area_sqft) },
            {
              label: 'No. of rooms',
              value: has(recce.number_of_rooms) ? String(recce.number_of_rooms) : '',
            },
            { label: 'Build up area (approx. sq ft)', value: sqft(recce.built_up_area_sqft) },
            {
              label: 'No. of floors',
              value: has(recce.number_of_floors) ? String(recce.number_of_floors) : '',
            },
          ]}
        />
      </div>,
      has(projectTypeAnswer(site)) && (
        <div key="pt">
          <WSub className="wd-sub--lg">Project type &amp; site type</WSub>
          <ProjectTypeGrid site={site} itemGap={3.6} headGap={1.4} />
        </div>
      ),
      has(siteConditionAnswer(site)) && (
        <div key="sc">
          <WSub className="wd-sub--lg">Site condition</WSub>
          <SiteConditionGrid site={site} headingBox={false} itemGap={3.6} widths="57mm 57mm 1fr" />
        </div>
      ),
      [lift, recce.staircase_width, recce.material_entry_point].some(has) && (
        <div key="ac" style={{ marginTop: '13mm' }}>
          <WSub>Access for material &amp; labour</WSub>
          <WFields
            omitEmpty
            cols={3}
            items={[
              { label: 'Lift available (Y/N) & size', value: lift },
              { label: 'Staircase width', value: recce.staircase_width },
              { label: 'Material entry point', value: recce.material_entry_point },
            ]}
          />
        </div>
      ),
      [recce.water_connection, recce.power_load_available, recce.drainage_point_location].some(
        has,
      ) && (
        <div key="ut">
          <WSub>Utilities available on site</WSub>
          <WFields
            omitEmpty
            cols={3}
            items={[
              { label: 'Water connection', value: recce.water_connection },
              { label: 'Power load available', value: recce.power_load_available },
              { label: 'Drainage point location', value: recce.drainage_point_location },
            ]}
          />
        </div>
      ),
      [
        recce.working_hours_allowed,
        recce.material_movement_rule,
        recce.society_rwa_restrictions,
      ].some(has) && (
        <div key="rw">
          <WSub>Society / RWA restrictions</WSub>
          <WFields
            omitEmpty
            cols={3}
            items={[
              { label: 'Working hours allowed', value: recce.working_hours_allowed },
              { label: 'Material movement rule', value: recce.material_movement_rule },
              ...(has(recce.society_rwa_restrictions)
                ? [{ label: 'Other restrictions', value: recce.society_rwa_restrictions }]
                : []),
            ]}
          />
        </div>
      ),
      has(recce.existing_condition) && {
        newPage: true,
        node: (
          <div>
            <WSub>Existing condition — note anything found</WSub>
            <WIntro style={{ margin: '-4.4mm 0 0' }}>
              Seepage, cracks, prior alterations, damage — record before any work touches the site.
            </WIntro>
            <WLines
              value={recce.existing_condition}
              count={3}
              lineHeight={11.7}
              charsPerLine={110}
              style={{ marginTop: '-3.3mm' }}
            />
          </div>
        ),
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
          skin: 'word',
          className: 'wd-table--open wd-sr-table',
          allowSplit: true,
          cols: ['Room', 'Length', 'Width', 'Height', 'Existing flooring / ceiling / notes'],
          template: '37.9mm 20.9mm 20.9mm 20.9mm 1fr',
          items: measured.map((r) => {
            const d = roomFeetInchesDraft(r);
            const type =
              r.room_type === 'OTHER' ? r.room_type_other : labelOf(ROOM_TYPE, r.room_type);
            return {
              key: r.id,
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
      <div key="how">
        <p className="wd-sr-lead">
          One photo. One arrow. One copy of the layout. That is the whole method — repeated as many
          times as you took photos in that room.
        </p>
        <div className="wd-sr-figure">
          <img src={howTo1} alt="Mark where you stood; paste that photo next to it" />
        </div>
        <div className="wd-sr-figure">
          <img src={howTo2} alt="Same room, four photos" />
        </div>
        <p className="wd-sr-mark">*MARK DIRECTION ON EACH LAYOUR (NORTH, EAST, SOUTH AND WEST)</p>
        <div className="wd-sr-steps">
          <div className="wd-sr-steps__head">HOW TO FILL PART 2, STEP BY STEP</div>
          <ol>
            {STEPS.map((t, i) => (
              <li key={i}>
                <span>{i + 1}.</span>
                {t}
              </li>
            ))}
          </ol>
        </div>
      </div>,
    ],
  });

  /* 03.1 — What to Make Sure You Capture, Room by Room */
  sections.push({
    title: 'What to Make Sure You Capture, Room by Room',
    no: '03.1',
    unnumbered: false,
    blocks: [
      {
        table: {
          skin: 'word',
          className: 'wd-table--open wd-sr-capture',
          keepWhole: true,
          cols: ['Room', 'Make sure one photo each covers'],
          template: '43.7mm 1fr',
          items: CAPTURE.map(([room, what]) => ({ key: room, cells: [room, what] })),
        },
      },
      <div key="note" style={{ marginTop: '9mm' }}>
        <div
          className="wd-goldrule"
          style={{ borderBottomWidth: '1.5pt', marginBottom: '6.6mm' }}
        />
        <p className="wd-sr-lead">
          A close-up of a plumbing or electrical point still gets its own row — mark where you stood
          and which way you pointed the camera, exactly like any other shot.
        </p>
      </div>,
    ],
  });

  /* 04 — Layout & Photo Sheets */
  const layouts = [...(recce.floor_layouts || []), ...(recce.existing_site_layouts || [])]
    .map((l) => (typeof l === 'string' ? l : l?.url || l?.file_url))
    .filter(has);
  const blocks = [
    layouts.length > 0 && (
      <div key="fl">
        <div className="wd-sr-label">FLOOR LAYOUT</div>
        {layouts.slice(0, 2).map((url, i) => (
          <div key={i} className="wd-sr-paste">
            <div className="wd-sr-paste__head">Floor layout</div>
            {url && <Image src={url} alt={`Floor layout ${i + 1}`} />}
          </div>
        ))}
      </div>
    ),
    ...layouts.slice(2).map((url, i) => (
      <div key={`fl${i}`} className="wd-sr-paste">
        <div className="wd-sr-paste__head">Floor layout</div>
        <Image src={url} alt={`Floor layout ${i + 3}`} />
      </div>
    )),
  ];
  rooms.forEach((room, ri) => {
    const photos = bySort(room.photos, 'shot_number').filter((p) =>
      [
        p.photo_url,
        p.layout_image_url,
        p.marking_image_url,
        p.standing_position,
        p.camera_direction,
        p.notes,
      ].some(has),
    );
    const d = roomFeetInchesDraft(room);
    const type =
      room.room_type === 'OTHER' ? room.room_type_other : labelOf(ROOM_TYPE, room.room_type);
    const head = (
      <div>
        {ri === 0 && (
          <p className="wd-sr-lead" style={{ marginBottom: '4mm' }}>
            One block per room. Each row is one photo and its matching layout arrow.
          </p>
        )}
        <h3 className="wd-sr-room">ROOM {ri + 1}</h3>
        <p className="wd-sr-room__note">
          {[room.room_name, type, [d.length, d.width].filter(has).join(' × ')]
            .filter(has)
            .join(' — ')}
        </p>
      </div>
    );
    photos.forEach((p, i) =>
      blocks.push({
        newPage: i === 0,
        node: (
          <div key={`${room.id}-${i}`}>
            {i === 0 && head}
            <ShotRow photo={p} index={i} Image={Image} />
          </div>
        ),
      }),
    );
  });
  sections.push({ title: 'Layout & Photo Sheets', no: '04', blocks });

  return sections;
}

export default function SiteRecceLayout({ recce, Image, capturing }) {
  const projectName = recce.project?.name || recce.project_name || 'Project';
  const sections = useMemo(() => buildRecceSections(recce, Image), [recce, Image]);

  return (
    <PrintDocumentLayout
      capturing={capturing}
      variant="word"
      className="wd-sr"
      docType="Site Recce"
      footerLabel="SITE RECCE"
      title={projectName}
      wordCover={{
        title: 'SITE RECCE FORMAT',
        logoWidth: 46,
        logoTop: 58,
        after: (
          <div className="wd-sr-cover__foot">
            <div className="wd-sr-cover__lead">
              To be filled by the site engineer at the survey visit
            </div>
            <div className="wd-sr-cover__parts">
              <div>
                <span className="wd-sr-cover__part">PART 1</span>
                <span className="wd-sr-cover__what">TEXT &amp; CONTENT DETAILS</span>
              </div>
              <div>
                <span className="wd-sr-cover__part">PART 2</span>
                <span className="wd-sr-cover__what">LAYOUT &amp; PHOTO REFERENCE</span>
              </div>
            </div>
          </div>
        ),
      }}
      sections={sections}
    />
  );
}
