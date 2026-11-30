import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import * as puppeteer from 'puppeteer';
import { CdnService } from '@/modules/cdn/cdn.service';
import {
  fileScope,
  privateFileKey,
  type FileScope,
} from '@/modules/cdn/file-access';

const IMAGE_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
};

export class DocumentPdfRenderError extends Error {}

export async function inlineDocumentImage(
  cdn: CdnService,
  scope: FileScope,
  url: string,
) {
  const key = privateFileKey(url);
  const type = key && IMAGE_TYPES[extname(key).toLowerCase()];
  if (!key || !type || fileScope(key) !== scope) return null;
  try {
    const image = await cdn.downloadFile(key);
    return `data:${type};base64,${image.toString('base64')}`;
  } catch {
    return null;
  }
}

export async function renderDocumentPdf(
  layout: 'clientBrief' | 'siteRecce' | 'scopeOfWork',
  record: unknown,
  options?: unknown,
): Promise<Buffer> {
  const bundle = resolve(__dirname, '../../../../generated/document-pdf');
  let step =
    'loading the renderer bundle (run npm run build:document-pdf in backend)';
  let browser: puppeteer.Browser | undefined;
  try {
    const [script, css] = await Promise.all([
      readFile(resolve(bundle, 'renderer.js'), 'utf8'),
      readFile(resolve(bundle, 'renderer.css'), 'utf8'),
    ]);
    step =
      'launching Chromium (check PUPPETEER_EXECUTABLE_PATH or the Puppeteer browser cache)';
    browser = await puppeteer.launch({
      executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
      protocolTimeout: 30_000,
    });
    step = 'initializing the renderer page';
    // Use an isolated page with local assets. Stored URLs never become network requests.
    const page = await browser.newPage();
    await page.setRequestInterception(true);
    page.on('request', (request) => {
      void (request.url().startsWith('data:')
        ? request.continue()
        : request.abort());
    });
    await page.setContent(
      '<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body><main id="document"></main></body></html>',
    );
    await page.addStyleTag({ content: css });
    await page.addStyleTag({
      content:
        'body { margin: 0; } *, ::before, ::after { box-sizing: border-box; }',
    });
    await page.addScriptTag({ content: script });
    step = 'rendering the document layout';
    await page.evaluate(
      (name, data, renderOptions) =>
        (globalThis as any).DocumentPdf[name](data, renderOptions),
      layout,
      record,
      options,
    );
    step = 'printing the PDF';
    return Buffer.from(
      await page.pdf({ preferCSSPageSize: true, printBackground: true }),
    );
  } catch (cause) {
    const code = (cause as NodeJS.ErrnoException)?.code;
    throw new DocumentPdfRenderError(
      `Failed while ${step}${code && /^[A-Z0-9_]+$/.test(code) ? ` [${code}]` : ''}`,
      { cause },
    );
  } finally {
    await browser?.close();
  }
}
