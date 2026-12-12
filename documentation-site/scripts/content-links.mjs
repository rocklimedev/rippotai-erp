import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import { categories, docsDir, docRoute, isMarkdown, repoDir, resourceHref, slash, sourceFiles, sourceHref } from '../site-content.mjs';

const parser = unified().use(remarkParse);
export const parseMarkdown = (source) => parser.parse(source);
export const assetExtension = /\.(pdf|avif|gif|jpe?g|png|svg|webp|csv|xlsx|ods)$/i;
const imageExtension = /\.(avif|gif|jpe?g|png|svg|webp)$/i;
const within = (base, target) => {
  const relative = path.relative(base, target);
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
};

export function walk(node, visit) {
  visit(node);
  node.children?.forEach((child) => walk(child, visit));
}

export function textOf(node) {
  return node.value ?? node.alt ?? node.children?.map(textOf).join('') ?? '';
}

export function createLinkResolver() {
  const files = new Map(sourceFiles().map((file) => [
    slash(path.relative(docsDir, file)).toLowerCase(), file,
  ]));
  const guides = new Map(categories().map(({ name, entry }) => [name.toLowerCase(), entry]));

  return (source, url, image = false) => {
    if (!url || /^(?:[a-z][\w+.-]*:|\/\/|#)/i.test(url)) return { status: 'unchanged' };
    const [, encoded, suffix] = url.match(/^([^?#]*)(.*)$/);
    let decoded;
    try {
      decoded = decodeURIComponent(encoded);
    } catch {
      return { status: 'unavailable' };
    }
    const location = path.resolve(path.dirname(source), decoded);
    let relative = slash(path.relative(docsDir, location));
    let moved = false;
    if (!image && path.relative(docsDir, source) === 'README.md' &&
        relative === 'updatefd_documentation/README.md') {
      return { status: 'remapped', href: '/overview/#erp-implementation-guide' };
    }
    if (path.relative(docsDir, source) === 'README.md' && relative.startsWith('../')) {
      const oldRootLink = relative.slice(3);
      if (files.has(oldRootLink.toLowerCase())) {
        relative = oldRootLink;
        moved = true;
      }
    }
    const home = relative.replace(/\/$/, '').toLowerCase();
    const exact = files.get(home);
    if (exact) {
      const canonical = slash(path.relative(docsDir, exact));
      if (!image && isMarkdown(exact)) {
        return { status: moved ? 'remapped' : 'documentation', href: docRoute(canonical) + suffix };
      }
      if (assetExtension.test(exact) && (!image || imageExtension.test(exact)))
        return { status: 'attachment', href: resourceHref(canonical) + suffix };
      if (!image) return { status: 'repository', href: sourceHref(`documentation/${canonical}`) + suffix };
    }
    if (!image && guides.has(home))
      return { status: 'remapped', href: docRoute(guides.get(home)) + suffix };
    if (!image && !within(docsDir, location) && within(repoDir, location) && existsSync(location)) {
      const kind = statSync(location).isDirectory() ? 'tree' : 'blob';
      return { status: 'repository', href: sourceHref(slash(path.relative(repoDir, location)), kind) + suffix };
    }
    return { status: 'unavailable' };
  };
}

export function remarkContentLinks() {
  const resolve = createLinkResolver();
  return (tree, file) => {
    const source = path.resolve(String(file.path));
    if (!within(docsDir, source) || !isMarkdown(source)) return;
    if (path.relative(docsDir, source) === 'README.md') {
      const heading = tree.children.find((node) => node.type === 'heading' && textOf(node) === 'ERP implementation guide');
      if (heading) {
        heading.depth = 2;
        heading.data ??= {};
        heading.data.hProperties = { ...heading.data.hProperties, id: 'erp-implementation-guide' };
      }
    }
    const unavailable = new Set();
    const imageReferences = new Set();
    walk(tree, (node) => {
      if (node.type === 'imageReference') imageReferences.add(node.identifier);
    });
    walk(tree, (node) => {
      if (!['link', 'image', 'definition'].includes(node.type)) return;
      const image = node.type === 'image' || imageReferences.has(node.identifier);
      const result = resolve(source, node.url, image);
      if (result.href) node.url = result.href;
      if (result.status !== 'unavailable') return;
      if (image) throw new Error(`Missing image in ${slash(path.relative(docsDir, source))}: ${node.url}`);
      if (node.type === 'definition') unavailable.add(node.identifier);
      else {
        node.value = `${textOf(node)} (link unavailable)`;
        node.type = 'text';
        delete node.children;
      }
    });
    walk(tree, (node) => {
      if (node.type !== 'linkReference' || !unavailable.has(node.identifier)) return;
      node.value = `${textOf(node)} (link unavailable)`;
      node.type = 'text';
      delete node.children;
    });
  };
}
