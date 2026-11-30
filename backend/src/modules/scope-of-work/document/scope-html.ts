import { html } from '@/common/document-pdf/html';
import { wordDocument } from '@/common/document-pdf/word-document';
import { wordCover } from '@/common/document-pdf/word-cover';
import { buildSowSections } from './scope-sections';
import type { ScopeBrief, ScopeCoverPeople, ScopeRecord } from './types';

const footer = html`<footer class="wd-foot">SCOPE OF WORK</footer>`;

export function scopeHtml(
  sow: ScopeRecord,
  brief: ScopeBrief | null,
  people: ScopeCoverPeople,
  logo: string,
  signer?: { image?: string | null; name?: string },
) {
  const project = sow.project;
  return wordDocument({
    title: 'Scope of Work',
    className: 'wd-sow',
    footer,
    cover: wordCover({
      title: 'SCOPE OF WORK',
      className: 'wd-cover--stacked',
      logo,
      logoWidth: 44,
      logoTop: 57,
      rowsTop: 240,
      footer,
      fields: {
        project: project?.name || 'Project',
        address: project?.site_location,
        client: project?.client?.name,
        architect: people.architect,
        lead: people.lead,
      },
      goldLead: true,
    }),
    sections: buildSowSections(sow, brief, signer),
  });
}
