import { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useGetProjectsQuery } from '@/api/projects/project.api';
import {
  useListAdminDprQuery,
  useSaveAdminDprMutation,
  useDeleteAdminDprMutation,
  useCreateAdminDprDocumentMutation,
  useDownloadSavedAdminDprMutation,
} from '@/api/site-ops/admin-dpr.api';
import { SiteVideoField } from '@/components/SiteVideoField';
import { VideoLinksField } from '@/components/VideoLinks';
import { appConfirm } from '@/lib/app-dialog';
import { cleanLinks, validLink } from '@/lib/video-links';
import { DprCard } from './DprCard';
import { STATUSES, COLOR, today, overdue } from './dprShared';

const KEYS = [
  'report_date',
  'project_id',
  'work_status',
  'work_details',
  'contractor_working',
  'work_planned_tomorrow',
  'material_required_tomorrow',
  'material_sent_from_vendor',
  'material_sent_from_inventory',
  'issues_blockers',
  'work_pointer',
  'vendor_firm',
  'contractor_lead',
  'vendor_phone',
  'follow_up',
  'follow_up_details',
  'follow_up_pending_with',
  'follow_up_due_date',
  'follow_up_remarks',
];
const message = (e) => e?.data?.message?.toString() || 'Request failed. Please try again.';

export default function AdminDprBoardPage() {
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const [date, setDate] = useState(query.get('date') || today());
  const [project, setProject] = useState(query.get('project') || '');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const video = useRef(null);

  const scope = {
    kind: 'reports',
    limit: 200,
    ...(project && { project_id: project }),
  };
  const day = useListAdminDprQuery({
    ...scope,
    from_date: date,
    to_date: date,
  });
  const follow = useListAdminDprQuery({ ...scope, follow_up: true });
  const { data: projectData } = useGetProjectsQuery({});
  const projects = Array.isArray(projectData)
    ? projectData
    : projectData?.data || projectData?.items || [];
  const [save] = useSaveAdminDprMutation();
  const [remove] = useDeleteAdminDprMutation();
  const [archive, archiving] = useCreateAdminDprDocumentMutation();
  const [download, downloading] = useDownloadSavedAdminDprMutation();

  const dayRows = day.data?.data || [];
  const fuRows = follow.data?.data || [];
  const needle = search.trim().toLowerCase();
  const rows = (
    filter === 'fu' ? fuRows : dayRows.filter((r) => filter === 'all' || r.work_status === filter)
  ).filter((r) => !needle || JSON.stringify(r).toLowerCase().includes(needle));

  const discard = async () => !dirty || (await appConfirm('Discard unsaved changes?'));
  const open = async (row) => {
    if (busy || (row && row.id === draft?.id) || !(await discard())) return;
    setDraft(row && { ...row, session: row.id });
    setDirty(false);
  };
  const add = async () => {
    if (busy || !(await discard())) return;
    setDraft({
      session: `new-${Date.now()}`,
      report_date: date,
      project_id: project,
      work_status: 'Pending',
      video_links: [],
    });
    setDirty(false);
  };
  const change = (key, value) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setDirty(true);
  };
  // One-tap changes on a card save straight away and stay in step with an open draft.
  const patch = async (row, body) => {
    try {
      await save({ kind: 'reports', id: row.id, ...body }).unwrap();
      setDraft((d) => (d?.id === row.id ? { ...d, ...body } : d));
    } catch (e) {
      toast.error(message(e));
    }
  };
  const submit = async (event) => {
    event.preventDefault();
    const body = {
      kind: 'reports',
      id: draft.id,
      video_links: cleanLinks(draft.video_links),
    };
    if (!body.video_links.every(validLink))
      return toast.error('Check the video links before saving.');
    for (const key of KEYS)
      body[key] =
        draft[key] || (key === 'follow_up_due_date' ? null : key === 'follow_up' ? false : '');
    if (busy || !video.current?.ready()) return;
    const selected = video.current;
    setBusy(true);
    try {
      const saved = await save(body).unwrap();
      // Keep the new id so a failed video upload cannot create a second entry.
      setDraft((d) => ({ ...d, id: saved.id }));
      await selected.transfer(saved.id);
      setDraft(null);
      setDirty(false);
      toast.success('Entry saved');
    } catch (e) {
      toast.error(message(e));
    } finally {
      setBusy(false);
    }
  };
  const del = async () => {
    if (!(await appConfirm('Delete this work front?'))) return;
    try {
      await remove({ kind: 'reports', id: draft.id }).unwrap();
      setDraft(null);
      setDirty(false);
      toast.success('Work front deleted');
    } catch (e) {
      toast.error(message(e));
    }
  };
  const record = async (excel) => {
    try {
      const doc = await archive({
        from_date: date,
        to_date: date,
        ...(project && { project_id: project }),
      }).unwrap();
      if (excel) await download(doc.id).unwrap();
      else {
        toast.success('DPR saved to records');
        navigate(`/site-operations/admin-dpr/${doc.id}`);
      }
    } catch (e) {
      toast.error(message(e));
    }
  };

  const text = (key, label, type = 'text', max) => (
    <label>
      <span className="lbl">{label}</span>
      <input
        type={type}
        maxLength={max}
        value={draft[key] || ''}
        onChange={(e) => change(key, e.target.value)}
      />
    </label>
  );
  const area = (key, label) => (
    <label>
      <span className="lbl">{label}</span>
      <textarea value={draft[key] || ''} onChange={(e) => change(key, e.target.value)} />
    </label>
  );
  const chips = [
    ['all', 'All', dayRows.length, '#1f453b'],
    ...STATUSES.map((s) => [s, s, dayRows.filter((r) => r.work_status === s).length, COLOR[s]]),
    ['fu', 'Follow-ups', fuRows.length, '#e3a57c'],
  ];
  const waiting = archiving.isLoading || downloading.isLoading;

  return (
    <div className="adpr">
      <header className="top">
        <button
          type="button"
          className="btn white sm"
          onClick={async () => (await discard()) && navigate('/site-operations/admin-dpr')}
        >
          ← Records
        </button>
        <div className="mark">DPR</div>
        <div className="ttl">
          <b>Admin DPR</b>
          <small>
            {dayRows.length} work fronts · {date} · {fuRows.length} follow-ups
          </small>
        </div>
        <button
          type="button"
          className="btn white sm"
          onClick={async () =>
            (await discard()) && navigate('/site-operations/admin-dpr/coordination')
          }
        >
          Admin coordination
        </button>
        <select
          className="dark"
          aria-label="Project"
          value={project}
          onChange={async (e) => {
            const v = e.target.value;
            if (await discard()) {
              setProject(v);
              setDraft(null);
              setDirty(false);
            }
          }}
        >
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <input
          className="dark"
          type="date"
          aria-label="Date"
          value={date}
          onChange={async (e) => {
            const v = e.target.value || today();
            if (await discard()) {
              setDate(v);
              setDraft(null);
              setDirty(false);
            }
          }}
        />
      </header>

      <main className="wrap">
        <section className="main">
          <div className="sumrow">
            {chips.map(([key, label, count, color]) => (
              <button
                type="button"
                key={key}
                className="fchip"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                <i style={{ background: color }} />
                {label} <b>{count}</b>
              </button>
            ))}
            <input
              className="search"
              type="search"
              aria-label="Search"
              placeholder="Search work, vendors, follow-ups…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {day.isFetching || follow.isFetching ? (
            <p className="meta" role="status">
              Loading…
            </p>
          ) : null}
          {day.error || follow.error ? (
            <div className="empty" role="alert">
              {message(day.error || follow.error)}
            </div>
          ) : rows.length ? (
            rows.map((r, i) => (
              <DprCard
                key={r.id}
                row={r}
                index={i}
                selected={draft?.id === r.id}
                showDate={filter === 'fu'}
                onSelect={open}
                onCycle={(row) =>
                  patch(row, {
                    work_status:
                      STATUSES[(STATUSES.indexOf(row.work_status) + 1) % STATUSES.length],
                  })
                }
                onFollowUp={(row) =>
                  patch(row, {
                    follow_up: !row.follow_up,
                    ...(!row.follow_up && !row.follow_up_due_date && { follow_up_due_date: date }),
                  })
                }
              />
            ))
          ) : (
            <div className="empty">
              {filter === 'fu'
                ? 'No follow-ups marked.'
                : 'No work fronts for this project and date. Use “+ Work front” to add one.'}
            </div>
          )}
        </section>

        <aside className={`editor ${draft ? 'on' : ''}`}>
          {!draft ? (
            <div className="nosel">
              <b>No work front selected</b>
              <br />
              Tap a card to edit it, or change its status and follow-up in one tap.
            </div>
          ) : (
            <form onSubmit={submit}>
              <div className="hd">
                <h2>{draft.id ? 'Edit work front' : 'New work front'}</h2>
                <button type="button" className="btn white sm" onClick={() => open(null)}>
                  Close
                </button>
              </div>
              <span className="lbl">Status</span>
              <div className="statusgrid">
                {STATUSES.map((s) => (
                  <button
                    type="button"
                    key={s}
                    aria-pressed={draft.work_status === s}
                    onClick={() => change('work_status', s)}
                  >
                    <i style={{ background: COLOR[s] }} />
                    {s}
                  </button>
                ))}
              </div>
              <label>
                <span className="lbl">Project</span>
                <select
                  required
                  value={draft.project_id || ''}
                  onChange={(e) => change('project_id', e.target.value)}
                >
                  <option value="">Select project</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              {text('report_date', 'Date', 'date')}
              {text('work_details', 'Work details')}
              <div className="vbox">
                {text('work_pointer', 'Work pointer', 'text', 100)}
                <div className="two">
                  {text('vendor_firm', 'Vendor firm', 'text', 255)}
                  {text('contractor_lead', 'Contractor lead', 'text', 255)}
                </div>
                {text('vendor_phone', 'Contact phone', 'tel', 40)}
              </div>
              {text('contractor_working', 'Contractor and crew')}
              {text('work_planned_tomorrow', 'Planned tomorrow')}
              <div className="two">
                {text('material_required_tomorrow', 'Material needed tomorrow')}
                {text('material_sent_from_vendor', 'Material from vendor')}
              </div>
              {text('material_sent_from_inventory', 'Material from inventory')}
              {area('issues_blockers', 'Issues or blockers')}
              <SiteVideoField key={draft.session} ref={video} kind="reports" busy={busy} />
              <VideoLinksField
                embed
                links={draft.video_links}
                onChange={(links) => change('video_links', links)}
              />
              <div className="fbox">
                <label className="chk">
                  <input
                    type="checkbox"
                    checked={!!draft.follow_up}
                    onChange={(e) => change('follow_up', e.target.checked)}
                  />{' '}
                  Mark for follow-up
                </label>
                {draft.follow_up ? (
                  <>
                    {area('follow_up_details', 'What are we waiting for?')}
                    <div className="two">
                      {text('follow_up_pending_with', 'Pending with', 'text', 255)}
                      {text('follow_up_due_date', 'Due date', 'date')}
                    </div>
                    {area('follow_up_remarks', 'Follow-up remarks')}
                  </>
                ) : (
                  <div className="hint">
                    Turn on to record who this is waiting on and when it is due.
                  </div>
                )}
              </div>
              <div className="ft">
                {draft.id ? (
                  <button type="button" className="btn danger sm" disabled={busy} onClick={del}>
                    Delete
                  </button>
                ) : (
                  <span />
                )}
                <button type="submit" className="btn or sm" disabled={busy}>
                  {busy ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          )}
        </aside>
      </main>

      <div className="bar">
        <div className="info">
          <b>{dayRows.length}</b> work fronts ·{' '}
          <b>{dayRows.filter((r) => r.work_status === 'Blocked').length}</b> blocked ·{' '}
          <b>{fuRows.length}</b> follow-ups · <b>{fuRows.filter(overdue).length}</b> overdue
        </div>
        <button
          type="button"
          className="btn white sm"
          disabled={waiting || dirty}
          onClick={() => record(true)}
        >
          Export Excel
        </button>
        <button
          type="button"
          className="btn white sm"
          disabled={waiting || dirty}
          onClick={() => record(false)}
        >
          Save DPR
        </button>
        <button type="button" className="btn or" onClick={add}>
          + Work front
        </button>
      </div>
    </div>
  );
}
