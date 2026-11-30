import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  loadWordAssets,
  renderWordPdf,
} from '@/common/document-pdf/render-word-pdf';
import { scopeHtml } from './scope-html';
import type { ScopeBrief, ScopeCoverPeople, ScopeRecord } from './types';

export async function renderScopePdf(
  sow: ScopeRecord,
  brief: ScopeBrief | null,
  people: ScopeCoverPeople,
  signer?: { image?: string | null; name?: string },
) {
  const [{ css, logo }, scopeCss] = await Promise.all([
    loadWordAssets(),
    readFile(join(__dirname, 'assets/scope-of-work.css'), 'utf8'),
  ]);
  return renderWordPdf(
    scopeHtml(sow, brief, people, logo, signer),
    css + '\n' + scopeCss,
  );
}
