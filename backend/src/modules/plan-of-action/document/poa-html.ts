import { html } from '@/common/document-pdf/html';
import { wordCover } from '@/common/document-pdf/word-cover';
import { wordDocument } from '@/common/document-pdf/word-document';
import type { DocumentTerm } from '@/common/document-pdf/document-terms';
import { buildPoaSections, type PoaRecord } from './poa-sections';

export interface PoaCoverPeople {
  client?: string;
  architect?: string;
  lead?: string;
}

const footer = html`<footer class="wd-foot"></footer>`;

export function planOfActionHtml(
  plan: PoaRecord,
  terms: DocumentTerm[],
  people: PoaCoverPeople,
  logo: string,
) {
  return wordDocument({
    title: 'Plan of Action',
    className: 'wd-poa',
    bodyHeightMm: 241,
    footer,
    cover: wordCover({
      title: 'PLAN OF ACTION',
      className: 'wd-poa-cover',
      logo,
      logoWidth: 70,
      logoTop: 48,
      rowsTop: 236.5,
      footer,
      fields: {
        project: plan.project?.name || 'Project',
        address: plan.project?.site_location,
        client: people.client,
        architect: people.architect,
        lead: people.lead,
      },
    }),
    sections: buildPoaSections(plan, terms),
  });
}
