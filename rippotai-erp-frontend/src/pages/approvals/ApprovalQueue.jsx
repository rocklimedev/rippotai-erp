import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  approvalPath,
  useGetApprovalQueueQuery,
  useSetApprovalRuleMutation,
} from '@/api/doc-flow/approvals.api';
import { Button, Card, EmptyState, Page, PageHeader, Pill, prettyStatus } from '@/components/inos';
import { fmtDate } from '@/components/doc-list/doc-utils';
import FileThumbnail, { approvalThumbnail } from '@/pages/design-studio/FileThumbnail';
import { HistoryDrawer, ReviewMenu } from '@/components/doc-list/review';
import { usePermission } from '@/hooks/use-permission';
import { useAuth } from '@/context/AuthContext';
import { canUseDocumentRoute } from '@/lib/permissions';

function Assignment({ type, rule, roles, users, entityId }) {
  const [role, setRole] = useState(rule?.role_id ?? '');
  const [user, setUser] = useState(rule?.user_id ?? '');
  const [save, { isLoading }] = useSetApprovalRuleMutation();
  const changed = role !== (rule?.role_id ?? '') || user !== (rule?.user_id ?? '');
  const update = async () => {
    try {
      await save({
        type: type.key,
        role_id: role || null,
        user_id: user || null,
        ...(entityId ? { entity_id: entityId } : {}),
      }).unwrap();
      toast.success('Approval assignment saved');
    } catch (error) {
      toast.error(error?.data?.message || 'Could not save the assignment');
    }
  };
  return (
    <tr>
      <th scope="row">{type.label}</th>
      <td>
        <select
          className="inos-select"
          aria-label={type.label + ' approver role'}
          value={role}
          onChange={(event) => {
            setRole(event.target.value);
            setUser('');
          }}
        >
          <option value="">{entityId ? 'Use document type assignment' : 'Unassigned'}</option>
          {role && !roles.some(({ id }) => id === role) && (
            <option value={role} disabled>
              Assigned role is ineligible
            </option>
          )}
          {roles.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </td>
      <td>
        <select
          className="inos-select"
          aria-label={type.label + ' specific approver'}
          value={user}
          disabled={!role}
          onChange={(event) => setUser(event.target.value)}
        >
          <option value="">Anyone in the assigned role</option>
          {users
            .filter((item) => item.role_id === role)
            .map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          {user && !users.some((item) => item.id === user && item.role_id === role) && (
            <option value={user} disabled>
              Unavailable user
            </option>
          )}
        </select>
      </td>
      <td>
        <Button size="sm" loading={isLoading} disabled={!changed} onClick={update}>
          Save
        </Button>
      </td>
    </tr>
  );
}

export default function ApprovalQueue() {
  const allowed = usePermission('role-permissions', 'assign');
  const { user } = useAuth();
  const { data, isLoading, error, refetch } = useGetApprovalQueueQuery(undefined, {
    skip: !allowed,
    refetchOnMountOrArgChange: true,
  });
  const [filter, setFilter] = useState('');
  const [tab, setTab] = useState('pending');
  const [history, setHistory] = useState(null);
  const [selected, setSelected] = useState(null);
  const rules = new Map(
    data?.rules?.map((rule) => [`${rule.entity_type}:${rule.entity_id}`, rule]),
  );
  const pending = data?.pending?.filter((row) => !filter || row.type === filter) ?? [];
  const roles = data?.roles ?? [];
  const assignee = ({ type, id }) => {
    const rule = rules.get(`${type}:${id}`) ?? rules.get(`${type}:`);
    const role = roles.find(({ id }) => id === rule?.role_id);
    if (!role) return rule ? 'Assigned role is ineligible' : null;
    const assignedUser =
      rule.user_id &&
      data.users.find(({ id, role_id }) => id === rule.user_id && role_id === role.id);
    return rule.user_id
      ? assignedUser
        ? assignedUser.name + ' · ' + role.name
        : 'Assigned user unavailable'
      : role.name;
  };

  return (
    <Page>
      <PageHeader title="Approval Queue" trail={false} />
      {!allowed ? (
        <EmptyState
          title="Approval Queue is restricted"
          text="Managing approvers requires role assignment access."
        />
      ) : error ? (
        <EmptyState
          title="Could not load Approval Queue"
          text={error?.data?.message || 'Try refreshing the queue.'}
        />
      ) : isLoading || !data ? (
        <p role="status">Loading approval queue…</p>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
            <Button
              variant={tab === 'pending' ? 'primary' : 'secondary'}
              aria-pressed={tab === 'pending'}
              onClick={() => setTab('pending')}
            >
              Pending ({data.pending.length})
            </Button>
            <Button
              variant={tab === 'assignments' ? 'primary' : 'secondary'}
              aria-pressed={tab === 'assignments'}
              onClick={() => setTab('assignments')}
            >
              Approver assignments
            </Button>
            {tab === 'pending' && (
              <Button variant="ghost" onClick={() => refetch()}>
                Refresh
              </Button>
            )}
          </div>
          {tab === 'assignments' ? (
            <Card flush>
              <div className="inos-table-wrap">
                <table className="inos-table">
                  <thead>
                    <tr>
                      <th>Document type</th>
                      <th>Approver role</th>
                      <th>Specific user (optional)</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.types.map((type) => {
                      const rule = rules.get(`${type.key}:`);
                      return (
                        <Assignment
                          key={[type.key, rule?.role_id, rule?.user_id].join(':')}
                          type={type}
                          rule={rule}
                          roles={roles}
                          users={data.users}
                        />
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : (
            <Card flush>
              {selected &&
                (() => {
                  const label = [selected.code, selected.name].filter(Boolean).join(' · ');
                  const rule = rules.get(`${selected.type}:${selected.id}`);
                  return (
                    <div style={{ padding: 16 }}>
                      <Button variant="ghost" onClick={() => setSelected(null)}>
                        Close assignment
                      </Button>
                      <div className="inos-table-wrap">
                        <table className="inos-table">
                          <thead>
                            <tr>
                              <th>Document</th>
                              <th>Approver role</th>
                              <th>Specific user (optional)</th>
                              <th>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            <Assignment
                              key={[selected.id, rule?.role_id, rule?.user_id].join(':')}
                              type={{ key: selected.type, label }}
                              entityId={selected.id}
                              rule={rule}
                              roles={roles}
                              users={data.users}
                            />
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })()}
              <div style={{ padding: 16 }}>
                <select
                  className="inos-select"
                  aria-label="Filter by document type"
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                >
                  <option value="">All document types</option>
                  {data.types.map(({ key, label }) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              {pending.length ? (
                <div className="inos-table-wrap inos-table-wrap--stacked">
                  <table className="inos-table inos-table--stacked" role="table">
                    <thead>
                      <tr>
                        <th>Document</th>
                        <th>Project</th>
                        <th>Submitted by</th>
                        <th>Waiting since</th>
                        <th>Status</th>
                        <th>Approver</th>
                        <th>Review</th>
                      </tr>
                    </thead>
                    <tbody role="rowgroup">
                      {pending.map((row) => {
                        const path = approvalPath(row);
                        const code = [row.code, row.name, row.revision_label]
                          .filter(Boolean)
                          .join(' · ');
                        const assignment = assignee(row);
                        const canOpen = path && canUseDocumentRoute(user, path);
                        const file = canOpen ? approvalThumbnail(row) : null;
                        return (
                          <tr key={row.type + ':' + row.id} role="row">
                            <td className="inos-table__record">
                              <div className="dl-name-with-thumbnail">
                                {file && <FileThumbnail file={file} />}
                                {canOpen ? <Link to={path}>{code}</Link> : code}
                              </div>
                            </td>
                            <td data-column-label="Project">{row.project_name || '—'}</td>
                            <td data-column-label="Submitted by">{row.submitted_by_name || '—'}</td>
                            <td data-column-label="Waiting since">{fmtDate(row.since) || '—'}</td>
                            <td className="inos-table__status" data-column-label="Status">
                              {prettyStatus(row.status)}
                            </td>
                            <td data-column-label="Approver">
                              {assignment || <Pill tone="warn">Unassigned</Pill>}{' '}
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setSelected(row)}
                                aria-label={`Assign approver for ${code}`}
                              >
                                Assign
                              </Button>
                            </td>
                            <td className="inos-table__actions">
                              {row.can_decide && (
                                <ReviewMenu
                                  type={row.type}
                                  id={row.id}
                                  name={code}
                                  version={row.version}
                                  revisionLabel={row.revision_label}
                                  onOpenHistory={() => setHistory(row)}
                                  onDone={refetch}
                                />
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState title="No documents waiting for approval" />
              )}
            </Card>
          )}
        </>
      )}
      {history && (
        <HistoryDrawer
          type={history.type}
          id={history.id}
          name={history.name || history.type_label}
          version={history.version}
          revisionLabel={history.revision_label}
          onClose={() => {
            setHistory(null);
            refetch();
          }}
        />
      )}
    </Page>
  );
}
