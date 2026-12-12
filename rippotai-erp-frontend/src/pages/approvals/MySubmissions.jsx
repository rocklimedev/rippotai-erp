import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList } from 'lucide-react';
import { approvalPath, useGetMySubmissionsQuery } from '@/api/doc-flow/approvals.api';
import { Button, Card, EmptyState, Page, PageHeader, Pill, SearchInput, Toolbar, prettyStatus } from '@/components/inos';
import { fmtDate } from '@/components/doc-list/doc-utils';
import { useAuth } from '@/context/AuthContext';
import { usePollingInterval } from '@/hooks/use-polling-interval';
import { canUseDocumentRoute } from '@/lib/permissions';
import '@/components/doc-list/doc-list.css';

export function submissionLabel(status) {
  return status === 'resubmit' ? 'Send for approval again' : prettyStatus(status);
}

const tone = {
  pending_approval: 'warn',
  approved: 'ok',
  rejected: 'bad',
  revision_requested: 'warn',
  resubmit: 'warn',
};

export default function MySubmissions() {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const pollingInterval = usePollingInterval(60_000);
  const { currentData: rows = [], isLoading, isFetching, isError, refetch } = useGetMySubmissionsQuery(user.id, {
    pollingInterval, refetchOnMountOrArgChange: true, refetchOnFocus: true,
  });
  const statuses = [...new Set(rows.map((row) => row.status))];
  const term = search.trim().toLowerCase();
  const shown = rows.filter((row) => (!status || row.status === status) &&
    [row.name, row.code, row.type_label, row.project_name].some((value) => value?.toLowerCase().includes(term)));

  return (
    <Page>
      <PageHeader title="My Submissions" trail={false} />
      <Card flush className="dl-card">
        <div className="dl-filters">
          <Toolbar>
            <SearchInput value={search} onChange={setSearch} placeholder="Search submissions" />
            <select className="inos-select dl-project" value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Submission status">
              <option value="">All statuses</option>
              {statuses.map((key) => <option key={key} value={key}>{submissionLabel(key)}</option>)}
            </select>
          </Toolbar>
        </div>
        {isError ? (
          <EmptyState title="Could not load submissions" action={<Button onClick={refetch}>Retry</Button>} />
        ) : isLoading ? (
          <p className="dl-loading" role="status">Loading submissions…</p>
        ) : !shown.length ? (
          <EmptyState icon={ClipboardList} title={rows.length ? 'No matching submissions' : 'No documents submitted for approval yet'} />
        ) : (
          <div className="inos-table-wrap inos-table-wrap--stacked">
            <table className="inos-table dl-table inos-table--stacked" aria-busy={isFetching || undefined}>
              <thead><tr><th>Document</th><th>Project</th><th>Submitted</th><th>Status</th></tr></thead>
              <tbody>
                {shown.map((row) => {
                  const path = approvalPath(row);
                  const title = row.name || row.code || row.type_label;
                  return (
                    <tr key={`${row.type}:${row.id}`}>
                      <td className="dl-name inos-table__record">
                        {canUseDocumentRoute(user, path) ? <Link className="dl-link" to={path}>{title}</Link> : <strong>{title}</strong>}
                        <div className="appr-sub">{[row.type_label, row.code !== title && row.code].filter(Boolean).join(' · ')}</div>
                      </td>
                      <td data-column-label="Project">{row.project_name || '—'}</td>
                      <td data-column-label="Submitted">{fmtDate(row.submitted_at)}</td>
                      <td data-column-label="Status"><Pill tone={tone[row.status] || 'mute'}>{submissionLabel(row.status)}</Pill></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </Page>
  );
}
