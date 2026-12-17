const ID = /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d+)$/i;
const SKIP = /\/(edit|new|create|upload|workspace\/?$)/i;

/** What a location is, for automatic tracking: a project page, a document page, or nothing. */
export function classifyLocation(pathname, search = '') {
  const parts = pathname.split('/').filter(Boolean);
  if (parts[0] === 'projects' && parts.length === 2 && ID.test(parts[1]))
    return { kind: 'project', id: parts[1] };
  if (SKIP.test(pathname) && !/[?&]view=1/.test(search)) return null;
  if (parts.some((p) => ID.test(p))) return { kind: 'document' };
  if (/[?&](checklistId|plannerId)=/.test(search) && /[?&]view=1/.test(search))
    return { kind: 'document' };
  return null;
}

