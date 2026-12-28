import { formatRevision } from '../../lib/format-revision.js';
import { statusLabel as formatStatusLabel } from '../../lib/status-label.js';

const REVIEW_LABELS = { approve: 'Approved', revise: 'Returned', reject: 'Rejected', archive: 'Archived' };
const time = (v) => v ? Date.parse(v) || 0 : 0;
const label = (v) => v == null || v === '' ? null : formatRevision(v);
const statusLabel = (v) => v ? formatStatusLabel(v) : null;

export function getCurrentFile(ctx) {
  return ctx?.files?.find((f) => f.current);
}

export function getCurrentVersion(ctx, reviews, fallback) {
  return getCurrentFile(ctx)?.version ?? ctx?.version ?? reviews?.state?.snapshotVersion ?? fallback ?? (ctx && !['drawing', 'document'].includes(ctx.type) ? 1 : undefined);
}

// Numeric review versions are stored by the API; custom drawing codes (e.g. R0)
// have no numeric version. Reviews target the latest uploaded revision, so use
// the file in effect at the review time only when the exact revision is known.
export function reviewRevisionLabel(review, type, files = []) {
  if (type === 'drawing') {
    if (review.version != null) {
      const match = files.find((f) => label(f.version) === label(review.version));
      return label(match?.version ?? review.version);
    }
    const at = time(review.created_at);
    const candidates = files.filter((f) => time(f.created_at) && time(f.created_at) <= at)
      .sort((a, b) => time(b.created_at) - time(a.created_at));
    if (candidates.length && (candidates.length === 1 ||
        time(candidates[0].created_at) !== time(candidates[1].created_at))) {
      return label(candidates[0].version);
    }
  }
  return label(review.version);
}

export function buildHistory({ type, id, ctx, reviews, version, revisionLabel, versionTerm = 'Revision', earlier = [], extraItems = [] }) {
  const files = ctx?.files ?? [];
  const current = label(getCurrentVersion(ctx, reviews, revisionLabel ?? version));
  const items = extraItems.map((item) => ({ ...item, kind: 'revision' }));
  for (const f of files) {
    items.push({
      key: 'file:' + f.id, kind: 'revision', version: label(f.version),
      label: f.current ? 'Current' : 'Uploaded', at: f.created_at,
      user: f.user_name, note: [f.filename, statusLabel(f.status), f.remarks].filter(Boolean).join(' · '),
      file: f, current: !!f.current,
    });
  }
  if (!files.length && (ctx || current != null)) {
    items.push({
      key: 'current', kind: 'revision', version: current,
      label: type === 'boq' ? 'Open revision' : 'Current',
      at: ctx?.updated_at, note: statusLabel(ctx?.status), current: true,
    });
  }
  for (const r of reviews?.reviews ?? []) {
    items.push({
      key: 'review:' + r.id, kind: 'review', version: reviewRevisionLabel(r, type, files),
      label: REVIEW_LABELS[r.action] || statusLabel(r.action),
      at: r.created_at, user: r.user_name, comment: r.comment, tone: r.action,
    });
  }
  const saved = reviews?.revisions ?? [];
  const knownVersions = new Set([current, ...saved.map((s) => label(s.version)), ...extraItems.map((e) => e.version)]);
  for (const s of saved) {
    const next = Number(s.version) + 1;
    const replacedBy = type !== 'boq' && s.version != null && Number.isFinite(next) && knownVersions.has(label(next)) ? 'Replaced by ' + label(next) : undefined;
    items.push({
      key: 'snap:' + s.id, kind: 'revision',
      version: type === 'boq' ? current : label(s.version),
      label: type === 'boq' ? 'Saved copy' : 'Saved',
      at: s.created_at, user: s.user_name, note: replacedBy, snapshot: s,
      href: '/projects/records/' + type + '/snapshot/' + s.id + (versionTerm === 'Revision' ? '?label=revision' : ''),
    });
  }
  for (const e of earlier) {
    if (e.id === id || files.some((f) => f.id === e.id)) continue;
    items.push({
      key: 'row:' + e.id, kind: 'revision', version: label(e.version),
      label: 'Earlier revision', at: e.updatedAt, earlier: e, href: e.viewTo,
    });
  }
  if (ctx?.created_at && !files.length) {
    items.push({
      key: 'created', kind: 'event', version: type === 'boq' ? current : 'Rev 1',
      label: 'Draft Created', at: ctx.created_at, user: ctx.created_by,
    });
  }
  return items.sort((a, b) => time(b.at) - time(a.at) || Number(!!b.current) - Number(!!a.current));
}

export function canReviewHistory({ caps, reviews, readOnly, type, currentFile, revisionId, pending }) {
  return !readOnly && !pending && caps?.canReview === true && reviews?.canReview === true &&
    (type !== 'drawing' || (!!currentFile && (!revisionId || revisionId === currentFile.id)));
}

export function canRestoreHistory({ caps, reviews, context, locked, readOnly, type, pending }) {
  return !locked && !readOnly && !pending && ['edit', 'create', 'full'].includes(caps?.level) &&
    (type !== 'boq' || !['approved', 'final', 'awaiting_approval'].includes(context?.status)) &&
    (type !== 'site-recce' || !!reviews && reviews.reviews?.every((r) => r.action !== 'approve'));
}
