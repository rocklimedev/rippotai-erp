import {
  loadWordAssets,
  renderWordPdf,
} from '@/common/document-pdf/render-word-pdf';
import { clientBriefHtml } from './brief-html';
import type { BriefRecord, CoverPeople } from './types';

export async function renderBriefPdf(brief: BriefRecord, people: CoverPeople) {
  const { css, logo } = await loadWordAssets();
  return renderWordPdf(clientBriefHtml(brief, people, logo), css);
}
