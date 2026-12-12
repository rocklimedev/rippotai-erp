import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  categories, docsDir, docRoute, isMarkdown, repoDir, resourceHref, siteDir, slash, sourceFiles, sourceHref,
} from '../site-content.mjs';
import { assetExtension, createLinkResolver, parseMarkdown, textOf, walk } from './content-links.mjs';

const generated = path.join(siteDir, '.generated');
const staticDir = path.join(generated, 'static');
if (path.dirname(generated) !== siteDir || path.basename(generated) !== '.generated')
  throw new Error('Unexpected generated asset directory');
rmSync(staticDir, { recursive: true, force: true });
mkdirSync(staticDir, { recursive: true });

function copyAsset(from, relative) {
  const target = path.join(staticDir, relative);
  mkdirSync(path.dirname(target), { recursive: true });
  copyFileSync(from, target);
}

copyAsset(path.join(repoDir, 'rippotai-erp-frontend/public/rippotai-favicon.png'), 'img/rippotai-favicon.png');

const dates = new Map();
try {
  const log = execFileSync('git', [
    '-c', 'core.quotePath=false', 'log', '--format=@%cs', '--name-only', '--', 'documentation/',
  ], { cwd: repoDir, encoding: 'utf8', maxBuffer: 8_000_000 });
  let date;
  for (const line of log.split(/\r?\n/)) {
    if (line.startsWith('@')) date = line.slice(1);
    else if (line.startsWith('documentation/') && !dates.has(line)) dates.set(line, date);
  }
} catch {
  // Archive builds may have no Git history.
}

const resolve = createLinkResolver();
const docs = [];
const attachments = [];
const repositoryFiles = [];
const unavailable = [];
const remapped = [];
let repositoryLinks = 0;
for (const file of sourceFiles()) {
  const relative = slash(path.relative(docsDir, file));
  if (!isMarkdown(relative)) {
    if (assetExtension.test(relative)) {
      copyAsset(file, `resources/${relative}`);
      attachments.push({ name: path.basename(relative), source: relative, href: resourceHref(relative) });
    } else {
      repositoryFiles.push({ source: relative, href: sourceHref(`documentation/${relative}`) });
    }
    continue;
  }
  const ast = parseMarkdown(readFileSync(file, 'utf8'));
  const heading = ast.children.find((node) => node.type === 'heading' && node.depth === 1);
  docs.push({
    source: relative,
    href: docRoute(relative),
    title: heading ? textOf(heading) : path.basename(relative, path.extname(relative)),
    date: dates.get(`documentation/${relative}`),
  });
  walk(ast, (node) => {
    if (!['link', 'image', 'definition'].includes(node.type)) return;
    const resolved = resolve(file, node.url, node.type === 'image');
    const item = { source: relative, line: node.position?.start.line, target: node.url };
    if (resolved.status === 'unavailable') unavailable.push(item);
    if (resolved.status === 'remapped') remapped.push({ ...item, href: resolved.href });
    if (resolved.status === 'repository') repositoryLinks++;
  });
}

const routes = new Set();
for (const doc of docs) {
  if (routes.has(doc.href)) throw new Error(`Duplicate documentation route: ${doc.href}`);
  routes.add(doc.href);
}

const recent = docs.filter(({ date, source }) => date && source !== 'README.md')
  .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title)).slice(0, 3);
const write = (name, data) => writeFileSync(path.join(generated, name), JSON.stringify(data, null, 2) + '\n');
write('site-data.json', { categories: categories(), attachments, repositoryFiles, recent, count: docs.length });
write('compatibility.json', { docs, attachments, repositoryFiles, unavailable, remapped, repositoryLinks });
console.log(`Prepared ${docs.length} pages, ${attachments.length} attachments and ${unavailable.length} unavailable source links.`);
