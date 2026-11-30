import { has } from './format';
import { html, type Html } from './html';

type Text = string | null | undefined;

export function wordCover({
  title,
  className,
  logo,
  logoWidth,
  logoTop,
  rowsTop,
  footer,
  fields,
  goldLead = false,
}: {
  title: string;
  className: string;
  logo: string;
  logoWidth: number;
  logoTop: number;
  rowsTop: number;
  footer: Html;
  fields: {
    project: Text;
    address: Text;
    client: Text;
    architect: Text;
    lead: Text;
  };
  goldLead?: boolean;
}) {
  const coverRows: {
    label: string;
    value: Text;
    wide?: boolean;
    gold?: boolean;
  }[][] = [
    [{ label: 'PROJECT:', value: fields.project, wide: true }],
    [
      { label: 'ADDRESS:', value: fields.address },
      { label: 'CLIENT:', value: fields.client },
    ],
    [
      { label: 'PRINCIPAL ARCHITECT:', value: fields.architect, gold: true },
      { label: 'PROJECT LEAD:', value: fields.lead, gold: goldLead },
    ],
  ];
  const rows = coverRows
    .map((row) => row.filter(({ value }) => has(value)))
    .filter((row) => row.length);

  return html`<section class="pd-page wd-cover ${className}">
    <div class="wd-cover__brand" style="padding-top:${logoTop - 22.9}mm">
      <img src="${logo}" alt="Rippotai" style="width:${logoWidth}mm" />
      <h1 class="wd-cover__title">${title}</h1>
    </div>
    <div class="wd-cover__rows" style="top:${rowsTop}mm">
      ${rows.map(
        (row) =>
          html`<div
            class="wd-cover__row${row[0].wide ? ' wd-cover__row--wide' : ''}"
          >
            ${row.map(
              (field) =>
                html`<div class="wd-cover__field">
                  <span class="wd-cover__label">${field.label}</span>
                  <span
                    class="wd-cover__value${field.gold
                      ? ' wd-cover__value--gold'
                      : ''}"
                    >${field.value}</span
                  >
                </div>`,
            )}
          </div>`,
      )}
    </div>
    ${footer}
  </section>`;
}
