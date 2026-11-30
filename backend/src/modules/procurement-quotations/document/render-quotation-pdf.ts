import type { Page } from 'puppeteer';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { withDocumentPage } from '@/common/document-pdf/render-document-pdf';
import { loadDocumentFonts } from '@/common/document-pdf/render-word-pdf';
import {
  quotationHtml,
  type QuotationCompany,
  type QuotationRecord,
} from './quotation-html';

async function prepareQuotation(
  page: Page,
  record: QuotationRecord,
  company: QuotationCompany,
  showPrices: boolean,
) {
  const [fonts, css, logo] = await Promise.all([
    loadDocumentFonts(),
    readFile(join(__dirname, 'assets/quotation.css'), 'utf8'),
    readFile(join(__dirname, 'assets/monogram.png')),
  ]);

  const styles = fonts + '\n' + css;
  const layout = quotationHtml(
    record,
    company,
    'data:image/png;base64,' + logo.toString('base64'),
    showPrices,
  );
  const document = (markup: string) =>
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Quotation</title><style>' +
    styles +
    '</style></head><body>' +
    markup +
    '</body></html>';
  await page.setContent(document(layout.measurementHtml));
  await page.evaluate(async () => {
    await globalThis.document.fonts.ready;
  });
  const heights = await page.$$eval('.pd-measure > .pd-block', (blocks) =>
    blocks.map((block) => block.getBoundingClientRect().height),
  );
  const { markup, pageCount } = layout.pages(heights);
  return { html: document(markup), pageCount };
}

export async function renderQuotationPreview(
  record: QuotationRecord,
  company: QuotationCompany,
  showPrices: boolean,
) {
  return withDocumentPage((page) =>
    prepareQuotation(page, record, company, showPrices),
  );
}

export async function renderQuotationPdf(
  record: QuotationRecord,
  company: QuotationCompany,
  showPrices: boolean,
) {
  return withDocumentPage(async (page, setStep) => {
    setStep('measuring the Quotation layout');
    const preview = await prepareQuotation(page, record, company, showPrices);
    setStep('printing the Quotation PDF');
    await page.setContent(preview.html);
    return Buffer.from(
      await page.pdf({ preferCSSPageSize: true, printBackground: true }),
    );
  });
}
