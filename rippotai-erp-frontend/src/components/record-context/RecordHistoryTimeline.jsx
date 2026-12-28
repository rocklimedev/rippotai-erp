import { ArrowUpRight } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { docMeta, fmtDayTime } from './codes';
import OpenFileLink from './OpenFileLink';
import { fileOpenPath } from './openFile';
import './record-context.css';

// This timeline is rendered only in the shared revision drawer.
export default function RecordHistoryTimeline({ type, id, items, onViewSnapshot, onViewEarlier }) {
  const { pathname, search } = useLocation();
  const drawingPath = docMeta('drawing').view(id);
  const isDrawingDetail = pathname.endsWith('/' + id);
  const drawingLink = (file) => {
    const params = new URLSearchParams(isDrawingDetail ? search : '');
    params.set('revision', file.id);
    return (isDrawingDetail ? pathname : drawingPath) + '?' + params.toString();
  };
  if (!items.length) return <p className="dl-empty">No history yet.</p>;
  return (
    <ol className="rc-timeline" data-testid="revision-timeline">
      {items.map((it) => (
        <li key={it.key} className={'rc-timeline__item' + (it.tone ? ' rc-tone--' + it.tone : '')} data-testid="history-item">
          <span className="rc-timeline__dot" aria-hidden />
          <div className="rc-timeline__body">
            <div className="rc-timeline__title">{[it.version, it.label].filter(Boolean).join(' · ')}</div>
            <div className="rc-timeline__meta">{[it.at && fmtDayTime(it.at), it.user, it.note].filter(Boolean).join(' · ')}</div>
            {it.comment && <p className="rc-timeline__comment">{it.comment}</p>}
            <div className="rc-history-actions">
              {it.file && type === 'drawing' && (
                <Link className="rc-link" to={drawingLink(it.file)} target="_blank" rel="noopener noreferrer">
                  Open {it.version || 'revision'} <ArrowUpRight aria-hidden size={14} />
                </Link>
              )}
              {it.file && type !== 'drawing' && (
                <OpenFileLink source={fileOpenPath(type, id, it.file)} title={it.file.filename}>
                  Open {it.version || 'file'}
                </OpenFileLink>
              )}
              {it.snapshot && (
                <button type="button" className="dl-link" onClick={() => onViewSnapshot(it)} data-testid="revision-view">View saved copy</button>
              )}
              {it.earlier && onViewEarlier && (
                <button type="button" className="dl-link" onClick={() => onViewEarlier(it.earlier)}>View</button>
              )}
              {it.href && (
                <Link className="rc-link" to={it.href} target="_blank" rel="noopener noreferrer" data-testid="open-snapshot">
                  Open {it.version || 'revision'} <ArrowUpRight aria-hidden size={14} />
                </Link>
              )}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
