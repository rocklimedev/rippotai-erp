import { useEffect, useState } from 'react';
import { ShieldCheck, ShieldX, Users } from 'lucide-react';
import { useGetUsersQuery } from '@/api/users/user.api';
import {
  useAddProjectTeamMemberMutation,
  useRemoveProjectTeamMemberMutation,
  useUpdateProjectTeamMemberMutation,
} from '@/api/projects/project.api';
import { Button, Card, EmptyState, Pill, SelectInput } from '@/components/inos';
import { useAccess } from '@/hooks/use-permission';
import api from '@/lib/api';

const excludedRoles = new Set(['admin', 'superadmin', 'developer', 'principalarchitect', 'client']);
const roleKey = (name) => (name ?? '').toLowerCase().replace(/[\s_-]+/g, '');
const PRINCIPAL = 'Principal Architect';
const LEAD = 'Project Lead';

export default function ProjectAccessTab({ project, refresh }) {
  const permissions = useAccess();
  const canAssign = permissions.can('projects', 'create');
  const canRemove = permissions.can('projects', 'delete');
  const [addMember] = useAddProjectTeamMemberMutation();
  const [updateMember] = useUpdateProjectTeamMemberMutation();
  const [removeMember] = useRemoveProjectTeamMemberMutation();
  const { data, isLoading, isError } = useGetUsersQuery({});
  const [access, setAccess] = useState(null);
  const [savingUser, setSavingUser] = useState(null);
  const [savingRole, setSavingRole] = useState(false);
  const [error, setError] = useState('');
  const endpoint = `/v1/projects/${project.id}/access`;

  useEffect(() => {
    const controller = new AbortController();
    api
      .get(endpoint, { signal: controller.signal })
      .then(({ data: entries }) => {
        if (!controller.signal.aborted) setAccess({ endpoint, entries });
      })
      .catch(() => {
        if (!controller.signal.aborted) setAccess({ endpoint, error: true });
      });
    return () => controller.abort();
  }, [endpoint]);

  const projectAccess = access?.endpoint === endpoint ? access : null;
  const loading = !projectAccess || isLoading;
  const unavailable = projectAccess?.error || isError;
  const users = Array.isArray(data) ? data : (data?.data ?? []);
  const members = project.team_members ?? [];
  const principals = members.filter((member) => roleKey(member.role_label) === 'principalarchitect');
  const leads = members.filter((member) => roleKey(member.role_label) === 'projectlead');
  const principalArchitects = new Set(principals.map((member) => member.user_id));
  const projectLeads = new Set(leads.map((member) => member.user_id));
  const roleAssignments = [...principals, ...leads];
  const staff = users
    .filter((user) => !excludedRoles.has(roleKey(user.role?.name)) && !principalArchitects.has(user.id))
    .sort((a, b) => (a.name || a.email || '').localeCompare(b.name || b.email || ''));

  const accessByUser = new Map(projectAccess?.entries?.map(({ user_id, allowed }) => [user_id, allowed]));

  async function saveAccess(userId, allowed) {
    setSavingUser(userId);
    setError('');
    try {
      await api.patch(`${endpoint}/${userId}`, { allowed });
      setAccess((current) => {
        if (current?.endpoint !== endpoint) return current;
        return {
          endpoint,
          entries: [
            ...current.entries.filter((entry) => entry.user_id !== userId),
            { user_id: userId, allowed },
          ],
        };
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Could not update project access.');
    } finally {
      setSavingUser(null);
    }
  }

  async function saveRole(mutate, body) {
    setSavingRole(true);
    setError('');
    try {
      await mutate({ projectId: project.id, ...body }).unwrap();
      await refresh();
    } catch (err) {
      setError(err?.data?.message || 'Could not update the project role.');
    } finally {
      setSavingRole(false);
    }
  }

  return (
    <Card
      flush
      title="Project Access"
      subtitle="Staff are allowed by default, subject to their existing permissions."
    >
      {error && <p className="inos-error mx-4 my-3" role="alert">{error}</p>}
      {roleAssignments.length > 0 && (
        <section className="border-b border-[var(--line)] p-4" aria-labelledby="project-role-assignments">
          <h3 id="project-role-assignments" className="inos-section-title">Assigned project roles</h3>
          <ul className="mt-2 grid gap-2">
            {roleAssignments.map((member) => (
              <li key={member.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong>{member.user?.name || member.user?.email || 'Staff member'}</strong>
                  {' · '}{member.role_label}{member.is_primary && roleKey(member.role_label) === 'projectlead' ? ' · Primary' : ''}
                </span>
                <div className="flex flex-wrap gap-2">
                  {roleKey(member.role_label) === 'projectlead' && !member.is_primary && (
                    <Button size="sm" disabled={savingRole || !!savingUser} onClick={() => saveRole(updateMember, { teamMemberId: member.id, is_primary: true })}>
                      Make primary
                    </Button>
                  )}
                  {canRemove && (
                    <Button size="sm" variant="ghost" disabled={savingRole || !!savingUser} onClick={() => saveRole(removeMember, { teamMemberId: member.id })}>
                      Remove role
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {unavailable ? (
        <p className="inos-error m-4" role="alert">
          {projectAccess?.error ? 'Could not load project access.' : 'Could not load staff.'}
        </p>
      ) : loading ? (
        <p className="pj-muted m-4" role="status">Loading project access…</p>
      ) : !staff.length ? (
        <EmptyState icon={Users} title="No eligible staff members" />
      ) : (
        <div className="inos-table-wrap inos-table-wrap--stacked">
          <table className="inos-table inos-table--stacked" role="table" aria-label="Project access">
            <thead>
              <tr>
                <th scope="col">Staff member</th>
                <th scope="col">Project role</th>
                <th scope="col">Access status</th>
                <th scope="col" className="actions">Action</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {staff.map((user) => {
                const isProjectLead = projectLeads.has(user.id);
                const allowed = isProjectLead || accessByUser.get(user.id) !== false;
                const action = allowed ? 'Restrict' : 'Allow';
                const assignable = canAssign && user.is_active !== false && (!isProjectLead || !principals.length);
                return (
                  <tr key={user.id} role="row">
                    <td className="inos-table__record">
                      <div className="font-semibold break-words">{user.name || user.email}</div>
                      {user.name && <div className="pj-muted text-xs break-words">{user.email}</div>}
                    </td>
                    <td data-column-label="Project role">
                      {isProjectLead && <div>{LEAD}</div>}
                      {assignable ? (
                        <SelectInput
                          aria-label={`Assign project role to ${user.name || user.email}`}
                          value=""
                          disabled={savingRole || !!savingUser}
                          onChange={({ target }) => {
                            if (!target.value) return;
                            saveRole(addMember, {
                              user_id: user.id,
                              role_label: target.value,
                              is_primary: target.value === LEAD && !leads.some((member) => member.is_primary),
                            });
                          }}
                        >
                          <option value="">Assign role…</option>
                          {!principals.length && <option value={PRINCIPAL}>{PRINCIPAL}</option>}
                          {!isProjectLead && <option value={LEAD}>{LEAD}</option>}
                        </SelectInput>
                      ) : !isProjectLead && '—'}
                    </td>
                    <td className="inos-table__status" data-column-label="Access status">
                      <Pill tone={allowed ? 'ok' : 'bad'} size="sm">
                        {allowed ? <ShieldCheck size={13} /> : <ShieldX size={13} />}
                        {allowed ? 'Allowed' : 'Restricted'}
                      </Pill>
                    </td>
                    <td className="actions inos-table__actions">
                      {isProjectLead ? (
                        <span className="pj-muted text-xs">Required by project role</span>
                      ) : (
                        <Button
                          className="min-h-11 sm:min-h-8"
                          variant={allowed ? 'secondary' : 'soft'}
                          size="sm"
                          disabled={Boolean(savingUser) || savingRole}
                          loading={savingUser === user.id}
                          aria-label={`${action} access for ${user.name || user.email}`}
                          onClick={() => saveAccess(user.id, !allowed)}
                        >
                          {action}
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
