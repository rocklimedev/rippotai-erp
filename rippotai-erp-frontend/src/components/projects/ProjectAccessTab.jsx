import { useEffect, useState } from 'react';
import { Loader2, ShieldCheck, ShieldX, Users } from 'lucide-react';

import { useGetUsersQuery } from '@/api/users/user.api';
import { Button, Card, Field, SelectInput, Pill } from '@/components/inos';
import api from '@/lib/api';

const protectedRoles = new Map([
  ['project lead', 'Project Lead'],
  ['principal architect', 'Principal Architect'],
]);

export default function ProjectAccessTab({ project }) {
  const { data, isLoading, isError } = useGetUsersQuery({});

  const [entries, setEntries] = useState(null);
  const [selected, setSelected] = useState('');
  const [initialAccess, setInitialAccess] = useState('allowed');
  const [savingUser, setSavingUser] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [error, setError] = useState('');

  const endpoint = `/v1/projects/${project.id}/access`;

  useEffect(() => {
    const controller = new AbortController();

    setEntries(null);
    setLoadError(false);
    setError('');
    setSelected('');

    api
      .get(endpoint, { signal: controller.signal })
      .then(({ data }) => setEntries(data))
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      });

    return () => controller.abort();
  }, [endpoint]);

  const staff = (Array.isArray(data) ? data : (data?.data ?? [])).filter(
    (user) => user.role?.name?.toUpperCase() !== 'CLIENT',
  );

  const accessByUser = new Map(entries?.map((entry) => [entry.user_id, entry]) ?? []);

  const rolesByUser = new Map();

  for (const member of project.team_members ?? []) {
    const label = member.role_label?.trim().replace(/\s+/g, ' ').toLowerCase();

    if (protectedRoles.has(label)) {
      rolesByUser.set(member.user_id, protectedRoles.get(label));
    }
  }

  const rows = staff.filter(({ id }) => accessByUser.has(id) || rolesByUser.has(id));

  const available = staff.filter(({ id }) => !accessByUser.has(id) && !rolesByUser.has(id));

  const loading = (!loadError && entries === null) || isLoading;
  const unavailable = loadError || isError;

  async function saveAccess(userId, allowed) {
    setSavingUser(userId);
    setError('');

    try {
      await api.patch(`${endpoint}/${userId}`, { allowed });

      setEntries((current) => [
        ...current.filter((entry) => entry.user_id !== userId),
        { user_id: userId, allowed },
      ]);

      setSelected((current) => (current === userId ? '' : current));
    } catch (err) {
      setError(err.response?.data?.message || 'Could not update project access.');
    } finally {
      setSavingUser(null);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();

    if (selected && !savingUser && !unavailable) {
      saveAccess(selected, initialAccess === 'allowed');
    }
  }

  return (
    <Card
      title="Project Access"
      subtitle="Manage staff permissions and control who can access this project."
      footer={
        <div className="flex items-center justify-between">
          <span className="text-sm" style={{ color: 'var(--text-3)' }}>
            {rows.length} staff member{rows.length !== 1 ? 's' : ''} configured
          </span>
          <span className="text-xs" style={{ color: 'var(--text-3)' }}>
            Project-level permissions
          </span>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        {/* Add staff */}
        <form
          onSubmit={handleSubmit}
          className="rounded-xl p-4"
          style={{
            background: 'var(--surface-2)',
            border: '1px solid var(--line)',
          }}
        >
          <div className="flex items-center gap-2 mb-4">
            <span className="inos-icon-tile inos-icon-tile--sm">
              <Users />
            </span>
            <div>
              <h3 className="text-sm font-semibold">Add staff member</h3>
              <p className="text-xs" style={{ color: 'var(--text-3)' }}>
                Assign project access to an existing staff member.
              </p>
            </div>
          </div>

          <div
            className="grid gap-4"
            style={{
              gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            }}
          >
            <Field label="Staff member">
              <SelectInput
                value={selected}
                disabled={loading || unavailable || !!savingUser}
                onChange={(event) => setSelected(event.target.value)}
              >
                <option value="">Select a staff member</option>
                {available.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name} · {user.email}
                  </option>
                ))}
              </SelectInput>
            </Field>

            <Field label="Initial access">
              <SelectInput
                value={initialAccess}
                disabled={!selected || unavailable || !!savingUser}
                onChange={(event) => setInitialAccess(event.target.value)}
              >
                <option value="allowed">Allowed</option>
                <option value="restricted">Restricted</option>
              </SelectInput>
            </Field>
          </div>

          <div className="flex justify-end mt-4">
            <Button
              type="submit"
              variant="primary"
              disabled={!selected || unavailable || !!savingUser}
              loading={savingUser === selected && !!selected}
            >
              Add user
            </Button>
          </div>
        </form>

        {/* Errors */}
        {unavailable && (
          <p className="inos-error" role="alert">
            {loadError ? 'Could not load project access.' : 'Could not load staff.'}
          </p>
        )}

        {error && (
          <p className="inos-error" role="alert">
            {error}
          </p>
        )}

        {/* Access table */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="inos-section-title">Staff permissions</h3>
            <span className="text-xs" style={{ color: 'var(--text-3)' }}>
              {rows.length} members
            </span>
          </div>

          <div className="inos-table-wrap">
            <table className="inos-table" aria-label="Project access">
              <thead>
                <tr>
                  <th scope="col">Staff member</th>
                  <th scope="col">Project role</th>
                  <th scope="col">Access status</th>
                  <th scope="col" className="actions">
                    Action
                  </th>
                </tr>
              </thead>

              <tbody>
                {!unavailable &&
                  rows.map((user) => {
                    const role = rolesByUser.get(user.id);

                    const allowed = !!role || !!accessByUser.get(user.id)?.allowed;

                    const action = allowed ? 'Restrict access' : 'Grant access';

                    const isSaving = savingUser === user.id;

                    return (
                      <tr key={user.id}>
                        <td>
                          <div className="font-semibold">{user.name}</div>
                          <div className="text-xs" style={{ color: 'var(--text-3)' }}>
                            {user.email}
                          </div>
                        </td>

                        <td>
                          {role ? (
                            <Pill tone="brand" size="sm">
                              {role}
                            </Pill>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>

                        <td>
                          <Pill tone={allowed ? 'ok' : 'bad'} size="sm">
                            {allowed ? <ShieldCheck size={13} /> : <ShieldX size={13} />}
                            {allowed ? 'Allowed' : 'Restricted'}
                          </Pill>
                        </td>

                        <td className="actions">
                          <Button
                            variant={allowed ? 'secondary' : 'soft'}
                            size="sm"
                            disabled={!!savingUser || !!role}
                            loading={isSaving}
                            aria-label={`${action} for ${user.name}`}
                            onClick={() => saveAccess(user.id, !allowed)}
                          >
                            {isSaving ? 'Saving...' : action}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}

                {!unavailable && !rows.length && (
                  <tr>
                    <td colSpan={4}>
                      <div className="inos-empty">
                        {loading ? (
                          <>
                            <Loader2 className="animate-spin" size={24} />
                            <p className="inos-empty__text">Loading project access...</p>
                          </>
                        ) : (
                          <>
                            <span className="inos-icon-tile inos-icon-tile--lg">
                              <Users />
                            </span>
                            <p className="inos-empty__title">No staff members added</p>
                            <p className="inos-empty__text">
                              Add a staff member above to configure project access.
                            </p>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Card>
  );
}
