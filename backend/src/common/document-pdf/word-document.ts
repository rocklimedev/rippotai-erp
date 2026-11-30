import { html, styleAttr, type Html } from './html';
import { has } from './format';
import type { WordSection, WordTable } from './word-types';

interface Block {
  node: Html;
  newPage?: boolean;
  sectionStart?: boolean;
  keepWithPrevious?: boolean;
  table?: object;
  tableStart?: boolean;
  continuation?: Html;
}

function tableBlocks(table: WordTable): Block[] {
  const style = styleAttr({ gridTemplateColumns: table.template });
  const extraClass = table.className ? ' ' + table.className : '';
  const heading = html`<div class="wd-thead${extraClass}" ${style}>
    ${table.cols.map((name) => html`<span>${name}</span>`)}
  </div>`;

  const rows = table.items.map(({ cells }, index) => ({
    table,
    tableStart: index === 0,
    continuation: index === 0 ? undefined : heading,
    node: html`<div>
      ${!table.keepWhole && index === 0 && table.headNode}
      ${!table.keepWhole && index === 0 && heading}
      <div class="wd-row${extraClass}" ${style}>
        ${cells.map((cell) => {
          const detail = cell && typeof cell === 'object' ? cell : null;
          return html`<span class="${detail?.className ?? ''}"
            >${detail ? detail.text : cell}${detail &&
            has(detail.sub) &&
            html`<span class="wd-row__sub">${detail.sub}</span>`}</span
          >`;
        })}
      </div>
    </div>`,
  }));
  return table.keepWhole
    ? [
        {
          node: html`<div>
            ${table.headNode}${heading}${rows.map(({ node }) => node)}
          </div>`,
        },
      ]
    : rows;
}

function sectionBlocks(section: WordSection): Block[] {
  const blocks = section.blocks.flatMap((spec): Block[] => {
    if (!spec) return [];
    if ('table' in spec) return tableBlocks(spec.table);
    if ('keep' in spec) return [{ node: spec.keep, keepWithPrevious: true }];
    if ('node' in spec) return [{ ...spec }];
    return [{ node: spec }];
  });
  const first = blocks[0];
  if (first) {
    first.newPage = section.newPage !== false || first.newPage;
    first.sectionStart = true;
    if (section.title)
      first.node = html`<div
          class="wd-sec${section.headClass ? ' ' + section.headClass : ''}"
        >
          <div class="wd-sec__line">
            ${section.no && html`<span class="wd-sec__no">${section.no}</span>`}
            <h2 class="wd-sec__title">${section.title}</h2>
          </div>
        </div>
        ${first.node}`;
  }
  return blocks;
}

const pixelsPerMm = 96 / 25.4;
const repeatedHeaderHeight = 15 * pixelsPerMm;

export function paginateDocumentBlocks(
  blocks: Block[],
  heights: number[],
  bodyHeight: number,
) {
  const pages: number[][] = [];
  let page: number[] = [];
  let used = 0;

  blocks.forEach((block, index) => {
    const sameTable = (other?: Block) =>
      Boolean(block.table && other?.table === block.table);
    const overflow = used + heights[index] > bodyHeight;
    let opening = heights[index];
    if (block.tableStart) {
      for (
        let offset = 1;
        offset <= 2 && sameTable(blocks[index + offset]);
        offset++
      ) {
        opening += heights[index + offset];
      }
    }

    if (
      page.length &&
      (block.newPage ||
        overflow ||
        (block.sectionStart && bodyHeight - used < 45 * pixelsPerMm) ||
        (block.tableStart && used + opening > bodyHeight))
    ) {
      const previous = page.at(-1)!;
      const carryPreviousRow =
        overflow &&
        !block.newPage &&
        block.continuation &&
        !sameTable(blocks[index + 1]) &&
        sameTable(blocks[previous]) &&
        !blocks[previous].tableStart &&
        page.length > 1;
      const carry =
        carryPreviousRow ||
        (overflow && block.keepWithPrevious && page.length > 1)
          ? page.splice(-1)
          : [];
      pages.push(page);
      page = carry;
      used = blocks[carry[0] ?? index].continuation ? repeatedHeaderHeight : 0;
      if (carry.length) used += heights[previous];
    }
    page.push(index);
    used += heights[index];
  });

  if (page.length) pages.push(page);
  return pages;
}

export function wordDocument({
  title,
  className,
  cover,
  footer,
  bodyHeightMm = 251.5,
  sections,
}: {
  title: string;
  className?: string;
  cover: Html;
  footer: Html;
  bodyHeightMm?: number;
  sections: WordSection[];
}) {
  const blocks = sections.flatMap(sectionBlocks);
  const document = (body: Html) =>
    html`<!doctype html>
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <title>${title}</title>
        </head>
        <body>
          <main
            class="pd-doc pd-doc--word is-capturing${className
              ? ' ' + className
              : ''}"
          >
            ${body}
          </main>
        </body>
      </html>`.markup;

  const block = (node: Html) => html`<div class="pd-block">${node}</div>`;

  return {
    measurementHtml: document(
      html`<div class="pd-measure">
        ${blocks.map(({ node }) => block(node))}
      </div>`,
    ),
    printHtml: (heights: number[]) =>
      document(
        html`${cover}
        ${paginateDocumentBlocks(
          blocks,
          heights,
          bodyHeightMm * pixelsPerMm,
        ).map(
          (indexes) =>
            html`<section class="pd-page wd-inner">
              <div class="wd-body">
                ${indexes.map((index, position) => {
                  const { node, continuation } = blocks[index];
                  return block(
                    html`${position === 0 && continuation
                      ? html`<div>${continuation}</div>`
                      : null}${node}`,
                  );
                })}
              </div>
              ${footer}
            </section>`,
        )}`,
      ),
  };
}
