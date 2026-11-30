import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readDocumentTerms } from '@/common/document-pdf/document-terms';
import {
  loadWordAssets,
  renderWordPdf,
} from '@/common/document-pdf/render-word-pdf';
import { planOfActionHtml, type PoaCoverPeople } from './poa-html';
import type { PoaRecord } from './poa-sections';

export async function renderPoaPdf(plan: PoaRecord, people: PoaCoverPeople) {
  const [{ css, logo }, poaCss] = await Promise.all([
    loadWordAssets(),
    readFile(join(__dirname, 'assets/plan-of-action.css'), 'utf8'),
  ]);
  return renderWordPdf(
    async (page) => {
      const terms = await readDocumentTerms(
        page,
        plan.terms_content_snapshot || plan.terms_version?.content_html,
      );
      return planOfActionHtml(plan, terms, people, logo);
    },
    css + '\n' + poaCss,
  );
}
