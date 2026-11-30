import { extname } from 'node:path';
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

export async function withDocumentPage<T>(
  render: (page: puppeteer.Page, setStep: (step: string) => void) => Promise<T>,
): Promise<T> {
  let step =
    'launching Chromium (check PUPPETEER_EXECUTABLE_PATH or the Puppeteer browser cache)';
  let browser: puppeteer.Browser | undefined;
  try {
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
    step = 'rendering the document layout';
    return await render(page, (nextStep) => {
      step = nextStep;
    });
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
