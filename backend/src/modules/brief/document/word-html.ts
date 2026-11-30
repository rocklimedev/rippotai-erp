import { html } from '@/common/document-pdf/html';
import { wordCover } from '@/common/document-pdf/word-cover';
import type { BriefRecord, CoverPeople } from './types';

export const footer = html`<footer class="wd-foot">Client Brief</footer>`;

export function cover(brief: BriefRecord, people: CoverPeople, logo: string) {
  return wordCover({
    title: 'CLIENT BRIEF',
    className: 'wd-cover--client-brief',
    logo,
    logoWidth: 39.7,
    logoTop: 61.7,
    rowsTop: 205,
    footer,
    fields: {
      project: brief.project?.name,
      address: brief.siteAddress || brief.project?.site_location,
      client: brief.project?.client?.name,
      architect: brief.principalArchitect || people.architect,
      lead: brief.projectLead || people.lead,
    },
  });
}
