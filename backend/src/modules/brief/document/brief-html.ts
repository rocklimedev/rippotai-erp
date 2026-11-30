import { wordDocument } from '@/common/document-pdf/word-document';
import { buildBriefSections } from './brief-sections';
import type { BriefRecord, CoverPeople } from './types';
import { cover, footer } from './word-html';

export function clientBriefHtml(
  brief: BriefRecord,
  people: CoverPeople,
  logo: string,
) {
  return wordDocument({
    title: 'Client Brief',
    cover: cover(brief, people, logo),
    footer,
    sections: buildBriefSections(brief),
  });
}
