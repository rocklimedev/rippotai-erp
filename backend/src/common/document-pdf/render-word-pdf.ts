import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { withDocumentPage } from '@/common/document-pdf/render-document-pdf';
import type { Page } from 'puppeteer';
import type { wordDocument } from './word-document';

const asset = (name: string) => readFile(join(__dirname, 'assets', name));
const fontWeights = [300, 400, 700];

export async function loadDocumentFonts() {
  const fonts = await Promise.all(
    fontWeights.map((weight) => asset('lato-' + weight + '.woff2')),
  );
  return fonts
    .map(
      (font, index) =>
        '@font-face { font-family: Lato; font-weight: ' +
        fontWeights[index] +
        '; src: url(data:font/woff2;base64,' +
        font.toString('base64') +
        ") format('woff2'); }",
    )
    .join('\n');
}

export async function loadWordAssets() {
  const [fontCss, css, logo] = await Promise.all([
    loadDocumentFonts(),
    asset('word.css'),
    asset('cover-logo.png'),
  ]);
  return {
    css: fontCss + '\n' + css.toString('utf8'),
    logo: 'data:image/png;base64,' + logo.toString('base64'),
  };
}

type WordDocument = ReturnType<typeof wordDocument>;

export async function renderWordPdf(
  layout: WordDocument | ((page: Page) => Promise<WordDocument>),
  css: string,
) {
  return withDocumentPage(async (page, setStep) => {
    const document = typeof layout === 'function' ? await layout(page) : layout;
    setStep('measuring the layout');
    await page.setContent(document.measurementHtml);
    await page.addStyleTag({ content: css });
    await page.evaluate(async () => {
      await globalThis.document.fonts.ready;
    });
    await page.$$eval('img', async (images) => {
      await Promise.all(images.map((image) => image.decode()));
    });
    const heights = await page.$$eval('.pd-measure > .pd-block', (blocks) =>
      blocks.map((block) => block.getBoundingClientRect().height),
    );

    setStep('printing the PDF');
    await page.setContent(document.printHtml(heights));
    await page.addStyleTag({ content: css });
    return Buffer.from(
      await page.pdf({ preferCSSPageSize: true, printBackground: true }),
    );
  });
}
