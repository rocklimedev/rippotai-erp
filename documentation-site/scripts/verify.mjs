import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { load } from 'cheerio';
import { docsDir, origin, siteDir } from '../site-content.mjs';

const build = path.join(siteDir, 'build');
const manifest = JSON.parse(readFileSync(path.join(siteDir, '.generated/compatibility.json'), 'utf8'));
const pages = new Map();
for (const route of ['/', '/resources/', ...manifest.docs.map(({ href }) => href)]) {
  const file = path.join(build, route, 'index.html');
  const $ = load(readFileSync(file, 'utf8'));
  assert($('h1').length, `Missing page heading at ${route}`);
  assert.equal($('link[rel=canonical]').attr('href'), new URL(route, origin).href);
  assert($('meta[name=description]').attr('content'), `Missing description at ${route}`);
  pages.set(route, $);
}

const unresolvedAnchors = [];
for (const [route, $] of pages) {
  $('main a[href], article a[href]').each((_, link) => {
    const target = new URL($(link).attr('href'), new URL(route, origin));
    if (target.origin !== origin || !target.hash) return;
    const name = decodeURIComponent(target.hash.slice(1));
    const targetPage = pages.get(target.pathname);
    if (targetPage && !targetPage('[id]').toArray().some((element) => element.attribs.id === name))
      unresolvedAnchors.push({ route, target: target.pathname + target.hash });
  });
  $('main img[src], article img[src]').each((_, image) => {
    const target = new URL($(image).attr('src'), new URL(route, origin));
    if (target.origin === origin)
      assert(existsSync(path.join(build, decodeURIComponent(target.pathname))), `Missing image ${target.pathname} at ${route}`);
  });
}

for (const { source, href } of manifest.attachments) {
  assert(readFileSync(path.join(build, decodeURIComponent(href))).equals(readFileSync(path.join(docsDir, source))),
    `Attachment differs from source: ${source}`);
}
for (const { source } of manifest.repositoryFiles)
  assert(!existsSync(path.join(build, 'resources', source)), `Unexpected resource: ${source}`);

const search = readdirSync(build).find((name) => /^search-index.*\.json$/.test(name));
assert(search, 'Local search index is missing');
const searchIndex = readFileSync(path.join(build, search), 'utf8');
for (const { href } of manifest.docs) {
  assert(searchIndex.includes(JSON.stringify(href)), `Local search index is missing ${href}`);
}
for (const asset of ['404.html', 'sitemap.xml', 'robots.txt'])
  assert(existsSync(path.join(build, asset)), `Missing generated file: ${asset}`);
writeFileSync(path.join(siteDir, '.generated/verification.json'), JSON.stringify({ unresolvedAnchors }, null, 2) + '\n');
console.log(`Verified ${pages.size} pages, ${manifest.attachments.length} attachments, the sitemap and local search index.`);
if (unresolvedAnchors.length) {
  console.warn(`Found ${unresolvedAnchors.length} unresolved anchors. See .generated/verification.json.`);
}
