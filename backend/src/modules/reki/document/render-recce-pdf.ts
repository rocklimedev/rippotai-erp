import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  loadWordAssets,
  renderWordPdf,
} from '@/common/document-pdf/render-word-pdf';
import { siteRecceHtml } from './recce-html';
import type { ReccePdfRecord } from './types';

const asset = (name: string) => readFile(join(__dirname, 'assets', name));
const jpeg = (bytes: Buffer) =>
  'data:image/jpeg;base64,' + bytes.toString('base64');

export async function renderReccePdf(recce: ReccePdfRecord) {
  const [{ css, logo }, recceCss, howTo1, howTo2] = await Promise.all([
    loadWordAssets(),
    asset('site-recce.css'),
    asset('recce-how-to-1.jpg'),
    asset('recce-how-to-2.jpg'),
  ]);

  return renderWordPdf(
    siteRecceHtml(recce, { logo, howTo1: jpeg(howTo1), howTo2: jpeg(howTo2) }),
    css + '\n' + recceCss.toString('utf8'),
  );
}
