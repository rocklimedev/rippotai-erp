import { useEffect, useState } from 'react';
import { useGetUsersQuery } from '@/api/users/user.api';
import { Button, Card, Field, SelectInput } from '@/components/inos';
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
  const accessByUser = new Map(entries?.map((entry) => [entry.user_id, entry]));
  const rolesByUser = new Map();
  for (const member of project.team_members ?? []) {
    const label = member.role_label?.trim().replace(/\s+/g, ' ').toLowerCase();
    if (protectedRoles.has(label)) rolesByUser.set(member.user_id, protectedRoles.get(label));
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

  return (
    <Card>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (selected && !savingUser && !unavailable) {
            saveAccess(selected, initialAccess === 'allowed');
          }
        }}
      >
        <Field label="Add staff member" htmlFor="project-access-user">
          <SelectInput
            id="project-access-user"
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
        <Field label="Initial access" htmlFor="project-initial-access">
          <SelectInput
            id="project-initial-access"
            value={initialAccess}
            disabled={!selected || unavailable || !!savingUser}
            onChange={(event) => setInitialAccess(event.target.value)}
          >
            <option value="allowed">Allowed</option>
            <option value="restricted">Restricted</option>
          </SelectInput>
        </Field>
        <Button type="submit" variant="primary" disabled={!selected || unavailable || !!savingUser}>
          {selected && savingUser === selected ? 'Adding…' : 'Add user'}
        </Button>
      </form>
      {unavailable && (
        <p role="alert">{loadError ? 'Could not load project access.' : 'Could not load staff.'}</p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="inos-table-wrap">
        <table className="inos-table" aria-label="Project access">
          <thead>
            <tr>
              <th scope="col">Staff member</th>
              <th scope="col">Project role</th>
              <th scope="col">Access</th>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            {!unavailable &&
              rows.map((user) => {
                const role = rolesByUser.get(user.id);
                const allowed = !!role || accessByUser.get(user.id)?.allowed;
                const action = allowed ? 'Restrict access' : 'Grant access';
                return (
                  <tr key={user.id}>
                    <th scope="row">
                      {user.name}
                      <br />
                      <small>{user.email}</small>
                    </th>
                    <td>{role || '—'}</td>
                    <td>{allowed ? 'Allowed' : 'Restricted'}</td>
                    <td>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={!!savingUser}
                        aria-label={`${action} for ${user.name}`}
                        onClick={() => saveAccess(user.id, !allowed)}
                      >
                        {savingUser === user.id ? 'Saving…' : action}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            {!unavailable && !rows.length && (
              <tr>
                <td colSpan={4}>
                  {loading ? 'Loading project access…' : 'No staff members added yet.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
