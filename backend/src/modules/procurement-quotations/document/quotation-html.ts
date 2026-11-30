import { paginateDocumentBlocks } from '@/common/document-pdf/word-document';
import { fmtDate, has } from '@/common/document-pdf/format';
import { html, styleAttr, type Html } from '@/common/document-pdf/html';
import {
  QUOTATION_DEFAULT_TERMS,
  quotationTotals,
} from '../procurement-quotations.service';
import type { ProcurementQuotation } from '../models/procurement-quotation.model';
import type { ProcurementQuotationItem } from '../models/procurement-quotation-item.model';

interface PaymentStage {
  stage?: string;
  date?: string;
  amount?: number;
  remarks?: string;
}

export type QuotationRecord = Partial<
  Pick<
    ProcurementQuotation,
    | 'quotation_number'
    | 'version'
    | 'quotation_date'
    | 'vendor_name'
    | 'vendor_type'
    | 'vendor_phone'
    | 'vendor_address'
    | 'project_name'
    | 'project_address'
    | 'terms'
    | 'approved_at'
  >
> & {
  created_at?: string | Date;
  project?: { name?: string; site_location?: string | null };
  vendor?: { company_name?: string | null; name?: string };
  approver?: { name?: string };
  approved_by?: string | null;
  approvalSignature?: string | null;
  items?: Partial<
    Pick<
      ProcurementQuotationItem,
      | 'sort_order'
      | 'item_name'
      | 'description'
      | 'rate'
      | 'quantity'
      | 'unit'
      | 'tax_percent'
      | 'remarks'
    >
  >[];
  payment_terms?: PaymentStage[];
};

export interface QuotationCompany {
  name: string;
  address: string;
  phone: string;
  email: string;
}

export const quotationCompanyDefaults: QuotationCompany = {
  name: 'Rippotai Architecture',
  address: 'B-3/33, Mianwali Nagar, New Delhi 110087',
  phone: '+91 88828 30560',
  email: 'sagar@rippotai.in',
};

const money = (value: number) =>
  '₹' +
  Number(value).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

function vendorPhone(value?: string | null) {
  const phone = value?.trim() || '';
  const match = /^(\+91)?(\d{5})(\d{5})$/.exec(phone.replace(/[\s-]/g, ''));
  return match
    ? [match[1], match[2], match[3]].filter(Boolean).join(' ')
    : phone;
}

function field(label: string, value?: string | null, strong = false) {
  if (!has(value)) return null;
  return html`<div class="pd-kv__item">
    <span class="pd-label">${label}</span>
    <div class="pd-value${strong ? ' pd-value--strong' : ''}">${value}</div>
  </div>`;
}
type Cell =
  | string
  | { text?: string | null; sub?: string | null; strong?: boolean };

interface Block {
  node: Html;
  sectionStart?: boolean;
  sectionEnd?: boolean;
  tableStart?: boolean;
  keepWithPrevious?: boolean;
  tight?: boolean;
  table?: object;
  continuation?: Html;
}

function heading(title: string) {
  return html`<div class="pd-section-head">
    <h2 class="pd-section-head__title">${title}</h2>
  </div>`;
}

function section(title: string, blocks: Block[]) {
  return blocks.map((block, index) => ({
    ...block,
    node: index === 0 ? html`${heading(title)}${block.node}` : block.node,
    sectionStart: index === 0,
    sectionEnd: index === blocks.length - 1,
  }));
}

function table(
  title: string,
  columns: string[],
  template: string,
  rows: Cell[][],
): Block[] {
  if (!rows.length) return [];
  const style = styleAttr({ gridTemplateColumns: template });
  const head = html`<div class="pd-rows__head" ${style}>
    ${columns.map(
      (column) =>
        html`<span${column.startsWith('#') ? html` style="text-align:right"` : null}>${column.replace(/^#/, '')}</span>`,
    )}
  </div>`;

  const nodes = rows.map(
    (row, index) =>
      html`<div
        class="pd-row${index === rows.length - 1 ? ' pd-row--last' : ''}"
        ${style}
      >
        ${row.map((cell, col) => {
          const detail = typeof cell === 'object' ? cell : null;
          const classes = [
            (detail?.strong ?? col === 0) && 'pd-row__title',
            columns[col].startsWith('#') && 'pd-row__num',
          ]
            .filter(Boolean)
            .join(' ');
          return html`<span class="${classes}"
            >${detail ? detail.text : cell}${has(detail?.sub) &&
            html`<span class="pd-row__sub">${detail?.sub}</span>`}</span
          >`;
        })}
      </div>`,
  );

  if (rows.length <= 5) return [{ node: html`<div>${head}${nodes}</div>` }];
  return nodes.map((node, index) => ({
    node: html`<div>${index === 0 && head}${node}</div>`,
    table: rows,
    tableStart: index === 0,
    tight: index < nodes.length - 1,
    continuation:
      index === 0
        ? undefined
        : html`<div>
            <span class="pd-label" style="margin-bottom:2.5mm"
              >${title} (continued)</span
            >${head}
          </div>`,
  }));
}

function signature(
  name: string | null | undefined,
  role: string,
  image?: string | null,
) {
  return html`<div>
    ${image
      ? html`<img
          src="${image}"
          alt="Signature"
          style="display:block;width:35mm;height:9mm;object-fit:contain;object-position:left"
        />`
      : ''}
    <div class="pd-sign__line"></div>
    <div class="pd-sign__who">${name || ' '}</div>
    <div class="pd-sign__role">${role}</div>
  </div>`;
}

export function quotationHtml(
  record: QuotationRecord,
  company: QuotationCompany,
  logo: string,
  showPrices: boolean,
) {
  const items = [...(record.items ?? [])].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0),
  );
  const totals = showPrices
    ? quotationTotals(
        items.map((item) => ({
          item_name: item.item_name ?? '',
          quantity: Number(item.quantity) || 0,
          rate: Number(item.rate) || 0,
          tax_percent: Number(item.tax_percent) || 0,
        })),
      )
    : null;
  const price = (amount: number) => (showPrices ? money(amount) : '—');
  const date = record.quotation_date || record.created_at;
  const vendor =
    record.vendor_name || record.vendor?.company_name || record.vendor?.name;
  const project = record.project_name || record.project?.name;
  const payment = (record.payment_terms ?? []).filter((stage) =>
    has(stage?.stage),
  );
  const savedTerms = (record.terms ?? '')
    .split(/\n+/)
    .map((term) => term.replace(/^\s*\d+[.)]\s*/, '').trim())
    .filter(Boolean);
  const terms = savedTerms.length ? savedTerms : [QUOTATION_DEFAULT_TERMS];
  const companyContact = [company.address, company.phone, company.email]
    .filter(has)
    .join(' · ');
  const approval = [
    'Approved by',
    record.approved_at && fmtDate(record.approved_at),
  ]
    .filter(has)
    .join(' · ');
  const totalLine = (label: string, amount: number, grand = false) =>
    html`<div class="pd-totals__line${grand ? ' pd-totals__line--grand' : ''}">
      <span>${label}</span
      ><span class="pd-totals__val"
        >${amount < 0 && showPrices ? '− ' : ''}${price(Math.abs(amount))}</span
      >
    </div>`;
  const contact = [
    field('Vendor name', vendor, true),
    field('Project name', project, true),
    field('Vendor type', record.vendor_type),
    field(
      'Project address',
      record.project_address || record.project?.site_location,
    ),
    field('Phone number', vendorPhone(record.vendor_phone)),
    field('Date', fmtDate(date)),
    field('Address', record.vendor_address),
  ];
  const particulars = items.map((item, index): Cell[] => {
    const quantity = Number(item.quantity);
    return [
      { text: String(index + 1), strong: false },
      { text: item.item_name, sub: item.description, strong: true },
      price(Number(item.rate) || 0),
      quantity > 0
        ? [
            quantity.toLocaleString('en-IN', { maximumFractionDigits: 3 }),
            item.unit?.toLowerCase(),
          ]
            .filter(has)
            .join(' ')
        : '',
      price(totals?.rows[index].amount ?? 0),
      item.remarks || '',
    ];
  });

  const blocks = [
    ...section('Quotation', [
      {
        node: contact.some(Boolean)
          ? html`<div class="pd-kv">${contact}</div>`
          : html``,
      },
    ]),
    ...section('Particulars', [
      ...table(
        'Particulars',
        [
          'S.No',
          'Particular',
          '#Rate (₹)',
          '#Quantity',
          '#Amount (₹)',
          'Remarks',
        ],
        '10mm 1fr 20mm 22mm 25mm 26mm',
        particulars,
      ),
      {
        keepWithPrevious: true,
        node: html`<div class="pd-totals">
          ${totalLine('Subtotal', totals?.subtotal ?? 0)}${totalLine(
            'Grand total',
            totals?.total ?? 0,
            true,
          )}
        </div>`,
      },
    ]),
    ...section(
      'Payment terms',
      table(
        'Payment terms',
        ['Stages', 'Date', '#Amount (₹)', 'Remarks'],
        '1fr 28mm 30mm 50mm',
        payment.map((stage) => [
          { text: stage.stage, strong: true },
          fmtDate(stage.date),
          !showPrices ? '—' : stage.amount == null ? '' : money(stage.amount),
          stage.remarks || '',
        ]),
      ),
    ),
    ...section('Terms & conditions', [
      {
        node: html`<ol class="pd-terms">
          ${terms.map(
            (term, index) =>
              html`<li>
                <span class="pd-terms__n">${index + 1}.</span
                ><span>${term}</span>
              </li>`,
          )}
        </ol>`,
      },
    ]),
    ...section('Signatures', [
      {
        node: html`<div>
          <div class="pd-sign">
            ${signature(
              record.approved_at ? record.approver?.name : '',
              approval,
              record.approvalSignature,
            )}${signature(vendor, "Contractor's signature")}
          </div>
        </div>`,
      },
    ]),
  ];

  const shell = (body: Html) =>
    html`<main class="pd-doc pd-doc--commerce pd-doc--compact">${body}</main>`;
  const blockHtml = (block: Block, continuation = false) =>
    html`<div
      class="pd-block${block.tight ? ' pd-block--tight' : ''}${block.sectionEnd
        ? ' pd-block--end'
        : ''}"
    >
      ${continuation && block.continuation}${block.node}
    </div>`;
  const measurementHtml = shell(
    html`<div class="pd-measure">
      ${blocks.map((block) => blockHtml(block))}
    </div>`,
  ).markup;

  return {
    measurementHtml,
    pages(heights: number[]) {
      const pages = paginateDocumentBlocks(
        blocks,
        heights,
        (245.5 * 96) / 25.4,
      );
      const content = shell(
        html`${pages.map(
          (indexes, page) =>
            html`<section class="pd-page pd-inner">
              <header class="pd-head">
                <div class="pd-head__brand">
                  <img src="${logo}" alt="Rippotai" />
                  <div class="pd-head__titles">
                    <span class="pd-head__doc">Quotation</span>
                    <span class="pd-head__project"
                      >${project || 'Quotation'}</span
                    >
                  </div>
                </div>
                <div class="pd-head__meta">${fmtDate(date, 'short')}</div>
              </header>
              <div class="pd-body">
                ${indexes.map((index, position) =>
                  blockHtml(
                    blocks[index],
                    position === 0 && !blocks[index].sectionStart,
                  ),
                )}
              </div>
              <footer class="pd-foot">
                <span class="pd-foot__company"
                  ><b>${company.name}</b>${companyContact &&
                  ' · ' + companyContact}</span
                >
                <span class="pd-foot__page"
                  >Page ${page + 1} of ${pages.length}</span
                >
              </footer>
            </section>`,
        )}`,
      );
      return { markup: content.markup, pageCount: pages.length };
    },
  };
}
