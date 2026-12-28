import { useState } from 'react';
import { toast } from 'sonner';

import { useGetApprovalQueueQuery, useSetApprovalRuleMutation } from '@/api/doc-flow/approvals.api';

import { Button, Card, EmptyState, Page, PageHeader } from '@/components/inos';

import { usePermission } from '@/hooks/use-permission';

/**
 * Individual approval assignment row
 */
function Assignment({ type, rule, roles, users }) {
  const [role, setRole] = useState(rule?.role_id ?? '');
  const [user, setUser] = useState(rule?.user_id ?? '');

  const [save, { isLoading }] = useSetApprovalRuleMutation();

  const changed = role !== (rule?.role_id ?? '') || user !== (rule?.user_id ?? '');

  const eligibleUsers = users.filter((item) => item.role_id === role);

  const update = async () => {
    try {
      await save({
        type: type.key,
        role_id: role || null,
        user_id: role ? user || null : null,
      }).unwrap();

      toast.success('Approval assignment saved');
    } catch (error) {
      toast.error(error?.data?.message || 'Could not save the assignment');
    }
  };

  return (
    <tr>
      <th scope="row">
        <div style={{ fontWeight: 600 }}>{type.label}</div>
      </th>

      <td>
        <select
          className="inos-select"
          aria-label={`${type.label} approver role`}
          value={role}
          disabled={isLoading}
          onChange={(event) => {
            setRole(event.target.value);
            setUser('');
          }}
        >
          <option value="">Unassigned</option>

          {role && !roles.some((item) => item.id === role) && (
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
          aria-label={`${type.label} specific approver`}
          value={user}
          disabled={!role || isLoading}
          onChange={(event) => setUser(event.target.value)}
        >
          <option value="">Anyone in the assigned role</option>

          {user && !eligibleUsers.some((item) => item.id === user) && (
            <option value={user} disabled>
              Assigned user unavailable
            </option>
          )}

          {eligibleUsers.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </td>

      <td>
        <Button size="sm" loading={isLoading} disabled={!changed || isLoading} onClick={update}>
          Save
        </Button>
      </td>
    </tr>
  );
}

/**
 * Approval Assignments Page
 *
 * This page is exclusively responsible for:
 * - Assigning approver roles to document types.
 * - Assigning optional specific users.
 * - Updating and removing approval assignments.
 */
export default function ApprovalQueue() {
  const allowed = usePermission('role-permissions', 'assign');

  // Existing API is retained because it supplies
  // document types, roles, users and assignment rules.
  const { data, isLoading, error } = useGetApprovalQueueQuery(undefined, {
    skip: !allowed,
    refetchOnMountOrArgChange: true,
  });

  if (!allowed) {
    return (
      <Page>
        <PageHeader title="Approval Assignments" trail={false} />

        <EmptyState
          title="Access Restricted"
          text="Managing approval assignments requires role assignment access."
        />
      </Page>
    );
  }

  if (isLoading || !data) {
    return (
      <Page>
        <PageHeader title="Approval Assignments" trail={false} />

        <p role="status">Loading approval assignments...</p>
      </Page>
    );
  }

  if (error) {
    return (
      <Page>
        <PageHeader title="Approval Assignments" trail={false} />

        <EmptyState
          title="Could Not Load Assignments"
          text={error?.data?.message || 'Unable to load approval assignments.'}
        />
      </Page>
    );
  }

  const types = data.types ?? [];
  const roles = data.roles ?? [];
  const users = data.users ?? [];
  const rules = new Map(
    (data.rules ?? []).map((rule) => [`${rule.entity_type}:${rule.entity_id}`, rule]),
  );

  return (
    <Page>
      <PageHeader title="Approval Assignments" trail={false} />

      <div style={{ marginBottom: 20 }}>
        <p style={{ color: 'var(--inos-text-muted)' }}>
          Configure which roles and users are responsible for approving each document type.
        </p>
      </div>

      <Card flush>
        {types.length > 0 ? (
          <div className="inos-table-wrap">
            <table className="inos-table">
              <thead>
                <tr>
                  <th>Document Type</th>
                  <th>Approver Role</th>
                  <th>Specific User (Optional)</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {types.map((type) => {
                  const rule = rules.get(`${type.key}:`) ?? null;

                  return (
                    <Assignment
                      key={type.key}
                      type={type}
                      rule={rule}
                      roles={roles}
                      users={users}
                    />
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="No Document Types Available"
            text="There are currently no document types available for approval assignment."
          />
        )}
      </Card>
    </Page>
  );
}
