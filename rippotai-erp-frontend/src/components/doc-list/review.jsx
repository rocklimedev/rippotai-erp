import { formatRevision } from '@/lib/format-revision';
// Review workflow UI shared by every document list and document view:
// ReviewMenu (Approve / Revise / Reject / Archive + history), the comment
// dialog and the history drawer (reviews with comments + saved revisions).
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { ChevronDown, History, MessageSquare, X } from 'lucide-react';
import { Button, Pill } from '@/components/inos';
import {
  useGetDocCapabilitiesQuery,
  useGetDocReviewsQuery,
  useReviewDocumentMutation,
  useSubmitDocumentMutation,
} from '@/api/doc-flow/doc-flow.api';
import { REVIEW_ACTIONS, REVIEW_STATE, fmtDateTime } from './doc-utils';
import RevisionViewer from './RevisionViewer';
import RecordHistoryTimeline from '@/components/record-context/RecordHistoryTimeline';
import { useGetRecordContextQuery } from '@/api/doc-flow/record-context.api';
import { buildHistory, canReviewHistory, canRestoreHistory, getCurrentFile, getCurrentVersion, reviewRevisionLabel } from '@/components/record-context/history-data';
import './doc-list.css';

const cx = (...c) => c.filter(Boolean).join(' ');

const ACTION = Object.fromEntries(REVIEW_ACTIONS.map((a) => [a.key, a]));

/* ------------------------------------------------------------ popover menu */

function useOutside(refs, onOut, active) {
  useEffect(() => {
    if (!active) return undefined;
    const h = (e) => !refs.some((r) => r.current && r.current.contains(e.target)) && onOut();
    const k = (e) => e.key === 'Escape' && onOut();
    document.addEventListener('mousedown', h);
    document.addEventListener('keydown', k);
    return () => {
      document.removeEventListener('mousedown', h);
      document.removeEventListener('keydown', k);
    };
  }, [refs, onOut, active]);
}

/**
 * Review button with the four decisions and the history entry.
 * Decisions require approval access for the specific record.
 */
export function ReviewMenu({
  type,
  id,
  name,
  canSubmit,
  count = 0,
  onOpenHistory,
  onDone,
  compact,
  revisionId,
  revisionLabel,
  version,
  readOnly = false,
}) {
  const [submit, { isLoading: submitting }] = useSubmitDocumentMutation();
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState(null);
  const {
    currentData: exact,
    isError,
    isFetching,
  } = useGetDocCapabilitiesQuery(
    { type, id },
    { skip: (!open && !action) || !type || !id, refetchOnMountOrArgChange: true },
  );
  const mayReview = !readOnly && !isFetching && !isError && exact?.canReview === true;
  const tracksSubmission = type === 'document' || type === 'drawing';
  const submissionState = exact?.submissionState;
  const maySubmit = !readOnly && (canSubmit ?? (tracksSubmission && exact?.canSubmit));
  const decisions = type === 'drawing' ? [{ key: 'choose', label: 'Give Review', icon: MessageSquare }] : REVIEW_ACTIONS;
  const [pos, setPos] = useState(null);
  const ref = useRef(null);
  const menu = useRef(null);
  const btn = useRef(null);
  const refs = React.useMemo(() => [ref, menu], []);
  const close = React.useCallback(() => setOpen(false), []);
  useOutside(refs, close, open);
  const toggle = () => {
    if (!open && btn.current) {
      const r = btn.current.getBoundingClientRect();
      const left = Math.min(Math.max(8, r.right - 210), window.innerWidth - 218);
      const below = window.innerHeight - r.bottom > 230;
      setPos(
        below ? { top: r.bottom + 4, left } : { bottom: window.innerHeight - r.top + 4, left },
      );
    }
    setOpen((o) => !o);
  };
  return (
    <div className="dl-review" ref={ref}>
      <button
        type="button"
        ref={btn}
        className={cx('dl-review__btn', compact && 'dl-review__btn--compact')}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
        data-testid="review-menu"
      >
        <span>Review</span>
        {count > 0 && (
          <span
            className="dl-review__count"
            title={`${count} review comment${count === 1 ? '' : 's'}`}
          >
            <MessageSquare aria-hidden size={11} />
            {count}
          </span>
        )}
        <ChevronDown aria-hidden size={14} />
      </button>
      {open &&
        createPortal(
          <div className="dl-menu" role="menu" style={pos} ref={menu}>
            {maySubmit && (
              <button
                type="button"
                role="menuitem"
                className="dl-menu__item"
                disabled={submitting || submissionState === 'pending' || (tracksSubmission && (isFetching || !exact))}
                onClick={async () => {
                  try {
                    const result = await submit({ type, id }).unwrap();
                    setOpen(false);
                    if (result.alreadyPending) toast.info('This revision is already pending approval');
                    else toast.success(submissionState === 'resubmit' ? 'Updated revision sent for approval' : 'Submitted for approval');
                    onDone?.();
                  } catch (error) {
                    toast.error(error?.data?.message || 'Could not submit for approval');
                  }
                }}
              >
                {submissionState === 'pending' ? 'Already Pending Approval'
                  : submissionState === 'resubmit' ? 'Send updated revision for approval'
                    : 'Submit for approval'}
              </button>
            )}
            {mayReview &&
              decisions.map((a) => (
                <button
                  key={a.key}
                  type="button"
                  role="menuitem"
                  className={cx('dl-menu__item', a.tone && `dl-menu__item--${a.tone}`)}
                  onClick={() => {
                    setOpen(false);
                    setAction(a.key);
                  }}
                >
                  <a.icon aria-hidden size={15} />
                  {a.label}
                </button>
              ))}
            {(maySubmit || mayReview) && <div className="dl-menu__sep" />}
            <button
              type="button"
              role="menuitem"
              className="dl-menu__item"
              onClick={() => {
                setOpen(false);
                onOpenHistory?.();
              }}
            >
              <History aria-hidden size={15} />
              History{count > 0 ? ` (${count})` : ''}
            </button>
          </div>,
          document.body,
        )}
      {action && mayReview && (
        <ReviewDialog
          type={type}
          id={id}
          name={name}
          action={action}
          revisionId={revisionId}
          revisionLabel={revisionLabel}
          version={version}
          onClose={() => setAction(null)}
          onDone={() => {
            setAction(null);
            onDone?.();
          }}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------ dialog */

function Overlay({ children, onClose, side, closeOnEscape = true }) {
  useEffect(() => {
    const k = (e) => closeOnEscape && e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose, closeOnEscape]);
  return createPortal(
    <div className={cx('dl-overlay', side && 'dl-overlay--side')} onMouseDown={(e) => { e.stopPropagation(); onClose?.(); }}>
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className={side ? 'dl-drawer' : 'dl-dialog'}
        role="dialog"
        aria-modal="true"
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function ReviewDialog({ type, id, name, action, revisionId, revisionLabel, onClose, onDone }) {
  const [decision, setDecision] = useState(action === 'choose' ? '' : action);
  const a = ACTION[decision];
  const Icon = a?.icon || MessageSquare;
  const [comment, setComment] = useState('');
  const [touched, setTouched] = useState(false);
  const [review, { isLoading }] = useReviewDocumentMutation();
  const { currentData: data } = useGetDocReviewsQuery({ type, id }, { skip: !id });
  const { currentData: context } = useGetRecordContextQuery({ type, id }, { skip: type !== 'drawing' || !id });
  const missing = a?.needsComment && !comment.trim();
  const submit = async () => {
    setTouched(true);
    if (!a || missing || isLoading) return;
    try {
      await review({
        entity_type: type, entity_id: id, action: decision, comment: comment.trim(),
        ...(revisionId ? { revision_id: revisionId } : {}),
      }).unwrap();
      toast.success(`${name || 'Document'}: ${a.past.toLowerCase()}`);
      onDone?.();
    } catch (e) {
      toast.error(e?.data?.message || 'Review could not be saved');
    }
  };
  return (
    <Overlay onClose={onClose}>
      <div className="dl-dialog__head">
        <span className={cx('dl-dialog__icon', `dl-tone--${a?.tone || 'mute'}`)}>
          <Icon aria-hidden size={18} />
        </span>
        <div style={{ minWidth: 0 }}>
          <h2 className="dl-dialog__title">{type === 'drawing' ? 'Drawing Review' : a.label}</h2>
          {(name || revisionLabel) && <p className="dl-dialog__sub">{[name, revisionLabel].filter(Boolean).join(" · ")}</p>}
        </div>
        <button type="button" className="dl-x" onClick={onClose} aria-label="Close">
          <X size={16} aria-hidden />
        </button>
      </div>
      <div className="dl-dialog__body">
        {type === 'drawing' && (
          <>
            <label className="inos-label" htmlFor="dl-review-status">Approval Status</label>
            <select id="dl-review-status" className="inos-select" value={decision} disabled={isLoading} onChange={(event) => setDecision(event.target.value)}>
              <option value="">Choose a decision</option>
              {REVIEW_ACTIONS.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
            </select>
          </>
        )}
        <label className="inos-label" htmlFor="dl-review-comment">
          Comment
          {a?.needsComment ? (
            <span className="req">*</span>
          ) : (
            <span className="opt">(optional)</span>
          )}
        </label>
        <textarea
          id="dl-review-comment"
          className="inos-textarea"
          rows={4}
          autoFocus
          value={comment}
          maxLength={4000}
          onChange={(e) => setComment(e.target.value)}
          aria-invalid={touched && missing ? true : undefined}
          placeholder={a?.needsComment ? 'What needs to change?' : 'Add a Note'}
          data-testid="review-comment"
        />
        {touched && missing && <span className="inos-error">A comment is required.</span>}
        {data?.reviews?.length > 0 && (
          <div className="dl-dialog__history">
            <div className="dl-subtitle">Previous Comments</div>
            <ReviewTimeline reviews={data.reviews.slice(0, 3)} type={type} files={context?.files} />
          </div>
        )}
      </div>
      <div className="dl-dialog__foot">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" onClick={submit} loading={isLoading} disabled={!a || isLoading} data-testid="review-submit">
          {type === 'drawing' ? 'Save Review' : a.label}
        </Button>
      </div>
    </Overlay>
  );
}

/* ------------------------------------------------------------ history */

export function ReviewTimeline({ reviews = [], type, files }) {
  if (!reviews.length) return <p className="dl-empty">No reviews yet.</p>;
  return (
    <ol className="dl-timeline">
      {reviews.map((r) => {
        const a = ACTION[r.action] || { past: REVIEW_STATE[r.action]?.label || r.action, icon: MessageSquare, tone: 'mute' };
        const label = reviewRevisionLabel(r, type, files);
        return (
          <li key={r.id} className="dl-timeline__item">
            <span className={cx('dl-timeline__dot', `dl-tone--${a.tone}`)}>
              <a.icon size={12} aria-hidden />
            </span>
            <div className="dl-timeline__body">
              <div className="dl-timeline__meta">
                <strong>{a.past}</strong>
                {label ? <span>{label}</span> : null}
                <span>{r.user_name || '—'}</span>
                <span>{fmtDateTime(r.created_at)}</span>
              </div>
              {r.comment && <p className="dl-timeline__comment">{r.comment}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Drawer with the review history (comments) and the revisions of one document.
 * earlier: other saved rows of the same document (row-based versions), [{id, version, updatedAt, viewTo}]
 */
export function HistoryDrawer({
  type, id, name, version, revisionLabel, versionTerm = 'Revision',
  onClose, earlier = [], onViewEarlier, initialTab = 'reviews', locked = false,
  readOnly = false, revisionId, displayedVersion, extraItems = [],
}) {
  const [tab, setTab] = useState(initialTab);
  const options = { skip: !type || !id, refetchOnMountOrArgChange: true };
  const reviewQuery = useGetDocReviewsQuery({ type, id }, options);
  const contextQuery = useGetRecordContextQuery({ type, id }, options);
  const capabilityQuery = useGetDocCapabilitiesQuery({ type, id }, options);
  const data = reviewQuery.currentData;
  const ctx = contextQuery.currentData;
  const caps = capabilityQuery.currentData;
  const currentFile = getCurrentFile(ctx);
  const currentVersion = getCurrentVersion(ctx, data, revisionLabel ?? version);
  const pending = [reviewQuery, contextQuery, capabilityQuery].some((q) => q.isFetching || q.isError);
  const historical = readOnly || (type === 'drawing' && !!revisionId && !!currentFile && revisionId !== currentFile.id);
  const canReview = canReviewHistory({ caps, reviews: data, readOnly: historical, type, currentFile, revisionId, pending });
  const canRestore = canRestoreHistory({ caps, reviews: data, context: ctx, locked, readOnly: historical, type, pending });
  const [action, setAction] = useState(null);
  const [viewing, setViewing] = useState(null);
  const items = buildHistory({ type, id, ctx, reviews: data, version, revisionLabel, versionTerm, earlier, extraItems });
  const count = items.filter((it) => it.kind === 'revision').length;
  const loading = (reviewQuery.isFetching && !data) || (contextQuery.isFetching && !ctx);
  const historyError = reviewQuery.isError || contextQuery.isError;
  const openReview = (key) => setAction({ key, revisionId: type === 'drawing' ? currentFile?.id : undefined });
  return (
    <Overlay onClose={onClose} side closeOnEscape={!action && !viewing}>
      <div className="dl-dialog__head">
        <div style={{ minWidth: 0, flex: 1 }}>
          <h2 className="dl-dialog__title">{name || 'Document'}</h2>
          <p className="dl-dialog__sub">
            {type === 'boq' ? 'Open revision' : 'Current ' + versionTerm.toLowerCase()} {currentVersion == null ? '—' : formatRevision(currentVersion)}
          </p>
          {historical && <p className="dl-dialog__sub">Viewing {formatRevision(displayedVersion ?? revisionLabel ?? '') || 'an earlier revision'} · Read-only</p>}
        </div>
        <button type="button" className="dl-x" onClick={onClose} aria-label="Close">
          <X size={16} aria-hidden />
        </button>
      </div>
      <div className="dl-drawer__tabs inos-segmented" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'reviews'} onClick={() => setTab('reviews')}>
          Reviews {data ? '(' + (data.reviews?.length ?? 0) + ')' : ''}
        </button>
        <button type="button" role="tab" aria-selected={tab === 'revisions'} onClick={() => setTab('revisions')}>
          {versionTerm}s {count ? '(' + count + ')' : ''}
        </button>
      </div>
      <div className="dl-drawer__body" role="tabpanel">
        {(historyError || capabilityQuery.isError) && (
          <div role="alert" className="dl-empty">
            {historyError ? 'Some history could not be loaded.' : 'Review permissions could not be verified.'}{' '}
            <button type="button" className="dl-link" onClick={() => {
              if (reviewQuery.isError) reviewQuery.refetch();
              if (contextQuery.isError) contextQuery.refetch();
              if (capabilityQuery.isError) capabilityQuery.refetch();
            }}>Retry</button>
          </div>
        )}
        {tab === 'reviews' ? (
          <>
            {canReview && (
              <div className="dl-drawer__actions">
                {type === 'drawing' ? (
                  <Button size="sm" icon={MessageSquare} onClick={() => openReview('choose')}>Give Review</Button>
                ) : REVIEW_ACTIONS.map((a) => (
                  <Button key={a.key} size="sm" icon={a.icon} onClick={() => openReview(a.key)}>{a.label}</Button>
                ))}
              </div>
            )}
            {reviewQuery.isFetching && !data ? <p className="dl-empty">Loading reviews…</p> :
              data && <ReviewTimeline reviews={data.reviews} type={type} files={ctx?.files} />}
          </>
        ) : (
          loading ? <p className="dl-empty">Loading history…</p> :
            (items.length > 0 || !historyError) && <RecordHistoryTimeline type={type} id={id} items={items}
              onViewSnapshot={setViewing} onViewEarlier={onViewEarlier} />
        )}
      </div>
      {viewing && (
        <RevisionViewer type={type} id={id} name={name} revision={viewing.snapshot} displayLabel={viewing.version}
          versionTerm={versionTerm} canRestore={canRestore} onClose={() => setViewing(null)}
          onRestored={() => { setViewing(null); window.location.reload(); }} />
      )}
      {action && (
        <ReviewDialog type={type} id={id} name={name} action={action.key} revisionId={action.revisionId}
          revisionLabel={formatRevision(currentVersion)} version={currentVersion}
          onClose={() => setAction(null)} onDone={() => setAction(null)} />
      )}
    </Overlay>
  );
}

/** Status pill for a document from its review state (falls back to the model status). */
export function ReviewStatusPill({ state, status, prettyStatus, toneFor }) {
  if (state && REVIEW_STATE[state])
    return <Pill tone={REVIEW_STATE[state].tone}>{REVIEW_STATE[state].label}</Pill>;
  if (status)
    return <Pill tone={toneFor(status)}>{prettyStatus(String(status).toLowerCase())}</Pill>;
  return <Pill tone="mute">Pending Review</Pill>;
}

/**
 * Review bar for a document's view page: status, version, latest comment,
 * the Review menu and the history drawer. Hidden when printing.
 */
export function DocumentReviewBar({ type, id, name, status, version: versionProp }) {
  const { data } = useGetDocReviewsQuery({ type, id }, { skip: !id || !type });
  const [open, setOpen] = useState(null);
  if (!id || !type) return null;
  const state = data?.state;
  const last = data?.reviews?.[0];
  const version = versionProp ?? state?.snapshotVersion;
  return (
    <div className="dl-viewbar" data-testid="doc-review-bar">
      <ReviewStatusPillLite state={state?.state} status={status} />
      {version ? (
        <button
          type="button"
          className="dl-version"
          onClick={() => setOpen('revisions')}
          title="Revisions"
        >
          {formatRevision(version)}
        </button>
      ) : null}
      <span className="dl-viewbar__last" title={last?.comment || undefined}>
        {last
          ? `${REVIEW_STATE[last.action]?.label || last.action} by ${last.user_name || '—'} · ${fmtDateTime(last.created_at)}${last.comment ? ` — “${last.comment}”` : ''}`
          : 'No Reviews Yet'}
      </span>
      <ReviewMenu
        type={type}
        id={id}
        name={name}
        count={data?.reviews?.length || 0}
        onOpenHistory={() => setOpen('reviews')}
      />
      {open && (
        <HistoryDrawer
          type={type}
          id={id}
          name={name}
          version={version}
          initialTab={open}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

function ReviewStatusPillLite({ state, status }) {
  if (state && REVIEW_STATE[state])
    return <Pill tone={REVIEW_STATE[state].tone}>{REVIEW_STATE[state].label}</Pill>;
  if (status)
    return (
      <Pill tone="mute">
        {String(status)
          .toLowerCase()
          .replace(/[_-]+/g, ' ')
          .replace(/^\w/, (m) => m.toUpperCase())}
      </Pill>
    );
  return <Pill tone="mute">Pending Review</Pill>;
}
