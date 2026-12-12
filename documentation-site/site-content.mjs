import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const siteDir = path.dirname(fileURLToPath(import.meta.url));
export const repoDir = path.dirname(siteDir);
export const docsDir = path.join(repoDir, 'documentation');
export const origin = 'https://docs-inos.rippotaiarchitecture.com';
export const description = 'Official INOS platform documentation and technical knowledge base.';
export const repoSource = 'https://github.com/rocklimedev/rippotai-erp';

const preferred = {
  platform: ['Platform', 'architecture-and-setup.md', 'Architecture, local setup, frontend and API.'],
  access: ['Identity & access', 'identity-and-permissions.md', 'Authentication, permissions and security.'],
  projects: ['Projects & planning', 'crm-projects-and-planning.md', 'CRM, project setup, planning and gates.'],
  design: ['Design Studio', 'design-studio.md', 'Drawing registers, revisions and design review.'],
  documents: ['Documents & approvals', 'documents-and-approvals.md', 'Document control, templates and approval flows.'],
  commercial: ['Commercial', 'procurement-and-ledger.md', 'BOQs, procurement, vendors and ledger workflows.'],
  'site-operations': ['Site operations', 'site-operations.md', 'Visits, daily reports, inventory and quality.'],
  'command-center': ['Command Center', 'README.md', 'Dashboards, gates and project evidence.'],
  storage: ['File storage', 'file-storage-and-nas.md', 'File delivery, CDN transfers and NAS storage.'],
  search: ['Search', 'README.md', 'Indexing, search APIs and record visibility.'],
  integrations: ['Integrations', 'README.md', 'Provider connections, sync and notifications.'],
  delivery: ['Delivery & maintenance', 'delivery-and-maintenance.md', 'Verification, migrations and deployment.'],
  history: ['Implementation history', 'implementation-history.md', 'Implementation notes and past audits.'],
};

export const isMarkdown = (name) => /\.mdx?$/i.test(name);
export const slash = (value) => value.split(path.sep).join('/');
export const sourceHref = (relative, kind = 'blob') =>
  `${repoSource}/${kind}/main/${relative.split('/').map(encodeURIComponent).join('/')}`;
export const resourceHref = (relative) =>
  `/resources/${relative.split('/').map(encodeURIComponent).join('/')}`;

export function docRoute(relative) {
  if (/^readme\.mdx?$/i.test(relative)) return '/overview/';
  if (/^search\/readme\.mdx?$/i.test(relative)) return '/search/overview/';
  const segments = relative.replace(/\.mdx?$/i, '').split('/');
  if (segments.at(-1).toLowerCase() === 'readme') segments.pop();
  return `/${segments.map((segment) => segment.toLowerCase().replace(/[ _]+/g, '-')).join('/')}/`;
}

export function sourceFiles(directory = docsDir) {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const location = path.join(directory, entry.name);
      if (entry.isDirectory()) return sourceFiles(location);
      return entry.isFile() ? [location] : [];
    })
    .sort();
}

export function categories() {
  const groups = readdirSync(docsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => {
      const directory = path.join(docsDir, name);
      const docs = sourceFiles(directory).filter(isMarkdown);
      if (!docs.length) return null;
      const [title, guide, summary] = preferred[name] ?? [
        name.replace(/[-_]/g, ' '), 'README.md', '',
      ];
      const candidate = path.join(directory, guide);
      const entry = slash(path.relative(docsDir, existsSync(candidate) ? candidate : docs[0]));
      return { name, title, summary, entry, route: docRoute(entry), count: docs.length };
    })
    .filter(Boolean);
  const order = Object.keys(preferred);
  return groups.sort((a, b) => {
    const rank = (name) => order.includes(name) ? order.indexOf(name) : order.length;
    return rank(a.name) - rank(b.name) || a.name.localeCompare(b.name);
  });
}
