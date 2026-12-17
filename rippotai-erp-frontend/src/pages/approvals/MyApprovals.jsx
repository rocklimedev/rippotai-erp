// My approvals: every document waiting for the current user's decision, across
// all document types. Review opens the shared Approve / Revise / Reject /
// Archive dialog with comments.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, PenLine } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { usePollingInterval } from '@/hooks/use-polling-interval';
import {
  Card,
  EmptyState,
  Page,
  PageHeader,
  Pill,
  SearchInput,
  Toolbar,
  prettyStatus,
} from '@/components/inos';
import { HistoryDrawer, ReviewMenu } from '@/components/doc-list/review';
import { fmtDate } from '@/components/doc-list/doc-utils';
import FileThumbnail, { approvalThumbnail } from '@/pages/design-studio/FileThumbnail';
import {
  approvalPath,
  useGetMyApprovalsCountQuery,
  useGetMyApprovalsQuery,
} from '@/api/doc-flow/approvals.api';
import '@/components/doc-list/doc-list.css';

const waited = (since) => {
  if (!since) return null;
  const days = Math.floor((Date.now() - new Date(since).getTime()) / 86400000);
  if (!Number.isFinite(days) || days < 1) return 'today';
  return days === 1 ? '1 day' : `${days} days`;
};

const recordCode = ({ code, project_code }) => {
  const suffix = project_code ? `-${project_code}` : '';
  return suffix && code?.endsWith(suffix) ? code.slice(0, -suffix.length) : code;
};

export default function MyApprovals() {
  const { user } = useAuth();
  const canManageSignature = ['ADMIN', 'SUPERADMIN'].includes(user?.role);
  const pollingInterval = usePollingInterval(60_000);
  const { data, isLoading, isFetching, error, refetch } = useGetMyApprovalsQuery(undefined, {
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
    pollingInterval,
  });
  const { refetch: refetchCount } = useGetMyApprovalsCountQuery();
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [history, setHistory] = useState(null);
  const rows = useMemo(() => (Array.isArray(data) ? data.filter((row) => row.can_decide) : []), [data]);
  const types = useMemo(
    () => [...new Map(rows.map((r) => [r.type, r.type_label])).entries()],
    [rows],
  );
  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows
      .filter((r) => !type || r.type === type)
      .filter(
        (r) =>
          !term ||
          [recordCode(r), r.name, r.type_label, r.project_name, r.submitted_by_name]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(term),
      );
  }, [rows, q, type]);
  const done = () => {
    refetch();
    refetchCount();
  };

  return (
    <Page>
      <PageHeader
        title="My Approvals"
        trail={false}
        info={isLoading || error ? null : `${rows.length} waiting for your decision`}
        actions={canManageSignature && (
          <Link className="inos-btn inos-btn--secondary" to="/settings/my-approvals/estimate-signature">
            <PenLine size={16} aria-hidden="true" /> Estimate Signature
          </Link>
        )}
      />
      <Card flush className="dl-card">
        <div className="dl-filters">
          <Toolbar>
            <SearchInput value={q} onChange={setQ} placeholder="Search Approvals" />
            <select
              className="inos-select dl-project"
              value={type}
              onChange={(e) => setType(e.target.value)}
              aria-label="Document Type"
            >
              <option value="">All documents</option>
              {types.map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </Toolbar>
        </div>
        {error ? (
          <EmptyState
            title="Could Not Load Approvals"
            text={error?.data?.message || 'Try again in a moment.'}
          />
        ) : isLoading ? (
          <div className="dl-loading">Loading…</div>
        ) : !shown.length ? (
          <EmptyState
            icon={CheckCircle2}
            title={rows.length ? 'No Matches' : 'Nothing Waiting for Your Decision'}
          />
        ) : (
          <div className="inos-table-wrap inos-table-wrap--stacked">
            <table
              className="inos-table dl-table inos-table--stacked"
              role="table"
              data-testid="approvals-table"
              aria-busy={isFetching || undefined}
            >
              <thead>
                <tr>
                  <th>Record</th>
                  <th>Project</th>
                  <th>Submitted by</th>
                  <th>Waiting Since</th>
                  <th>Status</th>
                  <th>Review</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {shown.map((r) => {
                  const to = approvalPath(r);
                  const revision = r.revision_label || (r.version != null ? `Rev ${r.version}` : '');
                  const label = [recordCode(r) || r.type_label, revision].filter(Boolean).join(' · ');
                  const file = approvalThumbnail(r);
                  return (
                    <tr key={`${r.type}:${r.id}`} role="row" data-testid="approval-row">
                      <td className="dl-name inos-table__record">
                        <div className="dl-name-with-thumbnail">
                          {file && <FileThumbnail file={file} />}
                          <div>
                            {to ? <Link to={to} className="dl-link">{label}</Link> : <strong>{label}</strong>}
                            <div className="appr-sub">
                              {r.type_label}
                              {r.name && r.name !== r.type_label ? ` · ${r.name}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="dl-project-cell" data-column-label="Project">
                        {r.project_id ? (
                          <Link to={`/projects/${r.project_id}`} className="appr-project">
                            {r.project_name}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td data-column-label="Submitted by">{r.submitted_by_name || '—'}</td>
                      <td className="dl-date" data-column-label="Waiting since">
                        {fmtDate(r.since)}
                        {waited(r.since) && <div className="appr-sub">{waited(r.since)}</div>}
                      </td>
                      <td className="inos-table__status" data-column-label="Status">
                        <Pill tone="warn">
                          {prettyStatus(String(r.status || '').toLowerCase())}
                        </Pill>
                      </td>
                      <td className="inos-table__actions">
                        <ReviewMenu
                          type={r.type}
                          id={r.id}
                          name={`${label} · ${r.type_label}`}
                          version={r.version}
                          revisionLabel={r.revision_label}
                          onOpenHistory={() => setHistory(r)}
                          onDone={done}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {history && (
        <HistoryDrawer
          type={history.type}
          id={history.id}
          name={[recordCode(history), history.type_label].filter(Boolean).join(' · ')}
          version={history.version}
          revisionLabel={history.revision_label}
          onClose={() => {
            setHistory(null);
            done();
          }}
        />
      )}
      <style>{`
        .appr-sub { font-size: 12.5px; color: var(--text-3); font-weight: 500; margin-top: 2px; white-space: normal; }
        .appr-project { color: var(--text-2); }
        .appr-project:hover { color: var(--brand); text-decoration: underline; }
      `}</style>
    </Page>
  );
}
