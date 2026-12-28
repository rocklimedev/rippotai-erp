// One work front, shared by the DPR board and the saved-record view.
import './admin-dpr-board.css';
import { fmt, overdue } from './dprShared';

export function DprCard({ row: r, index, selected, showDate, onSelect, onCycle, onFollowUp }) {
  const facts = [
    ['Crew', r.contractor_working],
    ['Tomorrow', r.work_planned_tomorrow],
    ['Material needed', r.material_required_tomorrow],
    ['From vendor', r.material_sent_from_vendor],
    ['From inventory', r.material_sent_from_inventory],
    ['Vendor', [r.vendor_firm, r.contractor_lead, r.vendor_phone].filter(Boolean).join(' · ')],
  ].filter(([, v]) => v);
  const late = overdue(r);
  const act = (fn) => (e) => {
    e.stopPropagation();
    fn?.(r);
  };
  return (
    <article
      className={`card ${r.work_status === 'Blocked' ? 'blocked' : ''} ${r.follow_up ? 'hasfu' : ''} ${selected ? 'sel' : ''} ${onSelect ? '' : 'readonly'}`}
      onClick={() => onSelect?.(r)}
    >
      <div className="idx">{index + 1}</div>
      <div>
        <h3>
          {onSelect ? (
            <button
              type="button"
              style={{ all: 'unset', cursor: 'pointer' }}
              onClick={act(onSelect)}
            >
              {r.work_details || 'Untitled work front'}
            </button>
          ) : (
            r.work_details || 'Untitled work front'
          )}
        </h3>
        <span className="proj-tag">{r.project?.name || 'No project'}</span>
        {r.work_pointer && <span className="ptr">{r.work_pointer}</span>}
        <div className="facts">
          {facts.map(([label, value]) => (
            <div className="fact" key={label}>
              <span>{label}</span>
              <span>{value}</span>
            </div>
          ))}
        </div>
        {r.issues_blockers && <div className="issue">⚑ {r.issues_blockers}</div>}
        {r.follow_up && (
          <div className={`fubox ${late ? 'late' : ''}`}>
            <b>Follow-up</b> · {r.follow_up_pending_with || 'Not assigned'} ·{' '}
            {late ? 'Overdue · ' : 'Due · '}
            {fmt(r.follow_up_due_date)}
            {r.follow_up_details && <div>{r.follow_up_details}</div>}
            {r.follow_up_remarks && <div>Remarks: {r.follow_up_remarks}</div>}
          </div>
        )}
        <div className="row">
          <button
            type="button"
            className={`pill ${r.work_status === 'In Progress' ? 'Progress' : r.work_status}`}
            disabled={!onCycle}
            onClick={act(onCycle)}
          >
            {r.work_status}
          </button>
          {onFollowUp && (
            <button
              type="button"
              className={`fu-btn ${r.follow_up ? 'on' : ''}`}
              aria-pressed={!!r.follow_up}
              onClick={act(onFollowUp)}
            >
              ⚑ {r.follow_up ? 'Follow-up marked' : 'Mark follow-up'}
            </button>
          )}
          {r.video_links?.length > 0 && (
            <span className="meta">{r.video_links.length} site video(s)</span>
          )}
          {showDate && <span className="meta">{fmt(r.report_date)}</span>}
        </div>
      </div>
    </article>
  );
}
