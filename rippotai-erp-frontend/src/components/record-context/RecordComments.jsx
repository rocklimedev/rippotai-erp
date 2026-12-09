import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageSquare, Send, X } from 'lucide-react';
import { useAddDocCommentMutation, useGetDocCommentsQuery } from '@/api/doc-flow/doc-flow.api';
import { useCliqChat } from '@/components/cliq/context';
import { Button } from '@/components/inos';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { usePollingInterval } from '@/hooks/use-polling-interval';
import { fmtDayTime } from './codes';
import './record-comments.css';

const MAIN = 'main';

function Comment({ item, onReply, children }) {
  const author = item.user_name || 'Unknown author';
  const initials = author
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();
  return (
    <li className="record-comment" data-comment-id={item.id}>
      <Avatar className="h-8 w-8" aria-hidden="true">
        <AvatarImage src={item.avatar_url || undefined} alt="" className="object-cover" />
        <AvatarFallback className="text-xs font-semibold">{initials}</AvatarFallback>
      </Avatar>
      <div className="record-comment__body">
        <div className="record-comment__meta">
          <strong>{author}</strong>
          <time dateTime={item.created_at}>{fmtDayTime(item.created_at)}</time>
        </div>
        <p>{item.comment}</p>
        <button className="record-comment__action" type="button" onClick={onReply}>
          Reply
        </button>
        {children}
      </div>
    </li>
  );
}

export default function RecordComments({ type, id }) {
  const [open, setOpen] = useState(false);
  const [drafts, setDrafts] = useState({});
  const [replyTo, setReplyTo] = useState(null);
  const [expandedThreads, setExpandedThreads] = useState({});
  const [postError, setPostError] = useState('');
  const trigger = useRef(null);
  const input = useRef(null);
  const feed = useRef(null);
  const postedId = useRef(null);
  const panelId = useId();
  const cliq = useCliqChat();
  const pollingInterval = usePollingInterval(15_000, open);
  const {
    currentData: comments,
    isFetching,
    isError,
    refetch,
  } = useGetDocCommentsQuery(
    { type, id },
    { skip: !open, refetchOnMountOrArgChange: true, pollingInterval, skipPollingIfUnfocused: true },
  );
  const [addComment, { isLoading: posting }] = useAddDocCommentMutation();
  const draftKey = replyTo?.id ?? MAIN;
  const draft = drafts[draftKey] ?? '';
  const title = type === 'drawing' ? 'Drawing comments' : 'Document comments';

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open || !postedId.current) return;
    const posted = feed.current?.querySelector(`[data-comment-id="${postedId.current}"]`);
    if (posted) {
      posted.scrollIntoView({ block: 'nearest' });
      postedId.current = null;
    }
  }, [open, comments]);

  const roots = [];
  const replies = new Map();
  for (const item of comments ?? []) {
    if (!item.parent_id) {
      roots.push(item);
      continue;
    }
    if (!replies.has(item.parent_id)) replies.set(item.parent_id, []);
    replies.get(item.parent_id).push(item);
  }

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  function selectReply(thread, author) {
    setReplyTo(thread ? { id: thread.id, author: author || 'Unknown author' } : null);
    setPostError('');
    if (thread) setExpandedThreads((previous) => ({ ...previous, [thread.id]: true }));
    input.current?.focus();
  }

  async function post(event) {
    event.preventDefault();
    const comment = draft.trim();
    if (!comment || posting) return;
    setPostError('');
    try {
      const posted = await addComment({ type, id, comment, parentId: replyTo?.id }).unwrap();
      postedId.current = posted.id;
      setDrafts((previous) => ({ ...previous, [draftKey]: '' }));
    } catch (error) {
      setPostError(error?.data?.message || 'Could not post. Try again.');
    }
  }

  return (
    <>
      <Button
        ref={trigger}
        size="sm"
        variant={open ? 'soft' : 'ghost'}
        icon={MessageSquare}
        title="Comments"
        aria-label="Comments"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={open ? close : () => setOpen(true)}
      />
      {open &&
        createPortal(
          <aside
            id={panelId}
            aria-labelledby={panelId + '-title'}
            className="record-comments inos-card"
            data-cliq={cliq.open ? (cliq.expanded ? 'expanded' : 'compact') : 'closed'}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return;
              event.stopPropagation();
              close();
            }}
          >
            <header className="record-comments__header">
              <h2 id={panelId + '-title'} className="inos-section-title">
                {title}
              </h2>
              <Button
                size="sm"
                variant="ghost"
                icon={X}
                aria-label="Close comments"
                onClick={close}
              />
            </header>
            <div
              ref={feed}
              className="record-comments__feed"
              role="region"
              aria-label="Comment threads"
              tabIndex={0}
            >
              {isError && (
                <p role="alert">
                  Could not load comments.{' '}
                  <Button size="sm" onClick={refetch}>
                    Retry
                  </Button>
                </p>
              )}
              {roots.length ? (
                <ul className="record-comments__list">
                  {roots.map((item) => {
                    const thread = replies.get(item.id) ?? [];
                    const expanded = Boolean(expandedThreads[item.id]);
                    return (
                      <Comment
                        key={item.id}
                        item={item}
                        onReply={() => selectReply(item, item.user_name)}
                      >
                        {thread.length > 0 && (
                          <button
                            className="record-comment__action record-comment__thread-toggle"
                            type="button"
                            aria-expanded={expanded}
                            onClick={() =>
                              setExpandedThreads((previous) => ({
                                ...previous,
                                [item.id]: !expanded,
                              }))
                            }
                          >
                            {expanded
                              ? 'Hide replies'
                              : `View ${thread.length} ${thread.length === 1 ? 'reply' : 'replies'}`}
                          </button>
                        )}
                        {expanded && (
                          <ul className="record-comments__replies">
                            {thread.map((reply) => (
                              <Comment
                                key={reply.id}
                                item={reply}
                                onReply={() => selectReply(item, reply.user_name)}
                              />
                            ))}
                          </ul>
                        )}
                      </Comment>
                    );
                  })}
                </ul>
              ) : (
                !isError && (
                  <p role="status">{isFetching ? 'Loading comments…' : 'No comments yet.'}</p>
                )
              )}
            </div>
            <form className="record-comments__composer" onSubmit={post}>
              {replyTo && (
                <div className="record-comments__reply-target">
                  <span>Replying to {replyTo.author}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={X}
                    aria-label="Cancel reply"
                    onClick={() => selectReply(null)}
                  />
                </div>
              )}
              <div className="record-comments__input">
                <textarea
                  ref={input}
                  className="inos-textarea"
                  aria-label={replyTo ? 'Write a reply' : 'Add a comment'}
                  placeholder={replyTo ? 'Write a reply…' : 'Add a comment…'}
                  rows={2}
                  maxLength={4000}
                  value={draft}
                  onChange={(event) => {
                    const value = event.target.value;
                    setDrafts((previous) => ({ ...previous, [draftKey]: value }));
                  }}
                  readOnly={posting}
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  icon={Send}
                  aria-label={replyTo ? 'Post reply' : 'Post comment'}
                  disabled={posting || !draft.trim()}
                />
              </div>
              {postError && (
                <p role="alert" className="inos-error">
                  {postError}
                </p>
              )}
            </form>
          </aside>,
          document.body,
        )}
    </>
  );
}
