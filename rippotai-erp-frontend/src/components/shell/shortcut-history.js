import { appForPath, canOpenApp, canUseDocumentRoute, routeRequirement } from '@/lib/permissions';
import { classifyLocation } from './visit-location';

const keys = [
  'view',
  'id',
  'documentId',
  'docId',
  'projectId',
  'plannerId',
  'checklistId',
  'deal',
  'tab',
];

export function shortcutPath(path, search = '') {
  if (
    !/^\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\/?$/i.test(path) ||
    /\/(new|create|upload|edit|logout|callback|reset-password)(\/|$)/i.test(path)
  )
    return null;
  const params = new URLSearchParams(search);
  const safe = new URLSearchParams();
  for (const key of keys) {
    const value = params.get(key);
    if (value && /^[a-z0-9_-]+$/i.test(value)) safe.set(key, value);
  }
  const to = safe.size ? path + '?' + safe : path;
  return to.length <= 1024 ? to : null;
}

export function visitKind(to) {
  const [path, search = ''] = to.split('?');
  const visit = classifyLocation(path, '?' + search);
  const req = routeRequirement(path, search);
  const detail = visit?.kind === 'document' || /(?:^|&)(documentId|docId|id)=/.test(search);
  if (!detail || req?.action === 'create') return 'page';
  if (req?.resource === 'drawings') return 'drawing';
  if (/^\/(clients|console|tasks|settings|calendar|approvals|crm\/leads)(\/|$)/.test(path))
    return 'page';
  return 'document';
}

export function historyOptions(user, history = {}, currentPath) {
  const options = new Map();
  for (const kind of ['document', 'drawing', 'page']) {
    if (
      kind === 'drawing' &&
      (!canOpenApp(user, 'design') || !user?.permissions?.includes('drawings:read'))
    )
      continue;
    const entry =
      kind === 'page' && history.page?.to === currentPath ? history.previous : history[kind];
    const [path, search] = entry?.to?.split('?') ?? [];
    const app = path && appForPath(path);
    const allowed =
      path &&
      shortcutPath(path, search) === entry.to &&
      (!app || canOpenApp(user, app)) &&
      canUseDocumentRoute(user, entry.to);
    const id = 'last-' + kind;
    options.set(id, {
      id,
      section: 'Recently Opened',
      label: 'Last Opened ' + kind[0].toUpperCase() + kind.slice(1),
      to: allowed ? entry.to : null,
      detail: allowed ? entry.label : 'No recent ' + kind + ' available',
    });
  }
  return options;
}
