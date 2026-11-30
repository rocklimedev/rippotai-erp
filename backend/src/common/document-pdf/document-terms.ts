import type { Page } from 'puppeteer';

export interface DocumentTerm {
  title?: string;
  body: string;
}

interface TermElement {
  tagName: string;
  textContent: string | null;
  children: ArrayLike<TermElement>;
}

export async function readDocumentTerms(
  page: Page,
  source?: string | null,
): Promise<DocumentTerm[]> {
  if (!source?.trim()) return [];
  if (!/<[a-z][\s\S]*>/i.test(source)) {
    return source
      .split(/\n+/)
      .map((line) => line.replace(/^\s*(\d+[.)]|[-•*])\s*/, '').trim())
      .filter(Boolean)
      .map((body) => ({ body }));
  }

  return page.evaluate((markup) => {
    // Keep stored markup inert and return plain text for the escaped document template.
    const template = globalThis.document.createElement('template');
    template.innerHTML = markup;
    const items: DocumentTerm[] = [];
    let current: DocumentTerm | undefined;
    const walk = (nodes: ArrayLike<TermElement>) => {
      for (const node of Array.from(nodes)) {
        const tag = node.tagName.toLowerCase();
        if (['h1', 'h2', 'script', 'style', 'template'].includes(tag)) continue;
        if (['ol', 'ul', 'div', 'section'].includes(tag)) {
          walk(node.children);
          continue;
        }
        const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
        if (!text) continue;

        if (['h3', 'h4', 'h5'].includes(tag)) {
          current = { title: text.replace(/^\d+[.)]\s*/, ''), body: '' };
          items.push(current);
        } else if (tag === 'li') {
          current = undefined;
          items.push({ body: text });
        } else if (current) {
          current.body = [current.body, text].filter(Boolean).join(' ');
        } else {
          items.push({ body: text.replace(/^\d+[.)]\s*/, '') });
        }
      }
    };
    walk(template.content.children);
    return items;
  }, source);
}
