// Roles & permissions: one role at a time, apps as collapsible rows, each
// with a named access level; expand an app to set each document / part.
import { appConfirm } from '@/lib/app-dialog';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ChevronRight, Lock, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import {
  useGetRolesQuery,
  useCreateRoleMutation,
  useUpdateRoleMutation,
  useDeleteRoleMutation,
  useGetRoleAccessCatalogueQuery,
  useGetRoleAccessQuery,
  useSetRoleAccessMutation,
  useSetLauncherAppMutation,
  useSetDocumentTypeAccessMutation,
} from '../../api/users/rbac.api';
import {
  Page,
  PageHeader,
  Card,
  Button,
  EmptyState,
  Field,
  TextArea,
  TextInput,
  Pill,
} from '@/components/inos';
import { ACCESS_LEVELS, appForPath, hasPermission, routeRequirement } from '@/lib/permissions';
import { groupFrontendRoutes } from '@/lib/frontend-route-access';
import FrontendRouteRestrictions from './FrontendRouteRestrictions';
import {
  AdminAccessDenied,
  AdminModal,
  ModalActions,
  adminCrumbs,
  humanize,
  plural,
} from './_admin-ui';

const LEVEL_TONE = {
  none: 'mute',
  view: 'info',
  edit: 'lilac',
  create: 'brand',
  full: 'ok',
  mixed: 'warn',
};
const LEVEL_LABEL = Object.fromEntries(ACCESS_LEVELS.map((l) => [l.key, l.label]));

// Use explicit groups for pages whose route does not identify a document resource.
const ROUTE_GROUPS = [
  [/^\/console\/(users|roles-permissions)(\/|$)/, 'admin.users'],
  [/^\/console\/(company-profile|estimate-signature)(\/|$)/, 'admin.settings'],
  [/^\/settings\/my-approvals\/estimate-signature(\/|$)/, 'admin.settings'],
  [/^\/console\/(project-phases|document-types|drawing-categories|project-structure|terms-and-conditions)(\/|$)/, 'admin.masters'],
  [/^\/console\/activity(\/|$)/, 'admin.activity'],
  [/^\/tasks\/notes(\/|$)/, 'tasks.notes'],
  [/^\/tasks(\/|$)/, 'tasks.tasks'],
  [/^\/projects\/(file-manager|templates)$/, 'project-libraries'],
  [/^\/projects\/project-files$/, 'projects.documents'],
  [/^\/projects(?:\/(?:new|:[^/]+)(?:\/|$)|$)/, 'projects.register'],
];

function routesByPermissionGroup(parts, paths) {
  const groups = new Map();
  for (const path of paths) {
    const explicit = ROUTE_GROUPS.find(([pattern]) => pattern.test(path))?.[1];
    const resource = routeRequirement(path)?.resource;
    const part = parts.find(({ key }) => key === explicit)
      ?? parts.find(({ permissions }) =>
        resource && permissions.some(({ name }) => name.startsWith(`${resource}:`)),
      )
      ?? (parts.length === 1 ? parts[0] : null);
    const key = explicit === 'project-libraries' ? explicit : part?.key ?? 'other';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(path);
  }
  return groups;
}

function LevelSelect({ value, onChange, available, disabled, label, testId }) {
  const options = ACCESS_LEVELS.filter((l) => !available || available.includes(l.key));
  return (
    <select
      className="inos-select rp-level"
      aria-label={label}
      data-testid={testId}
      data-level={value}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    >
      {value === 'mixed' && (
        <option value="mixed" disabled>
          Custom mix
        </option>
      )}
      {options.map((l) => (
        <option key={l.key} value={l.key}>
          {l.label}
        </option>
      ))}
    </select>
  );
}

function Legend() {
  return (
    <div className="rp-legend" aria-label="Access levels">
      {ACCESS_LEVELS.filter((l) => l.key !== 'none').map((l, i) => (
        <div key={l.key} className="rp-legend__item">
          <Pill tone={LEVEL_TONE[l.key]} size="sm">
            {i + 1}. {l.label}
          </Pill>
          <span>{l.description}</span>
        </div>
      ))}
    </div>
  );
}

export default function RolesPermissions() {
  const { user, refresh } = useAuth();
  const canRead = hasPermission(user, 'role-permissions', 'read');
  const canAssign = hasPermission(user, 'role-permissions', 'assign');
  const canManageApps = hasPermission(user, 'role-apps', 'update');
  const canEditRole = hasPermission(user, 'rbac', 'update');

  const { data: roles = [], isFetching: loadingRoles } = useGetRolesQuery(undefined, {
    skip: !canRead,
  });
  const { data: catalogue } = useGetRoleAccessCatalogueQuery(undefined, { skip: !canRead });
  const [pickedRoleId, setSelectedRoleId] = useState(null);
  const [roleSearch, setRoleSearch] = useState('');
  const [open, setOpen] = useState({});
  const [busyKey, setBusyKey] = useState(null);

  const selectedRoleId = roles.some((r) => r.id === pickedRoleId)
    ? pickedRoleId
    : (roles[0]?.id ?? null);

  const { currentData: access, isFetching: loadingAccess } = useGetRoleAccessQuery(selectedRoleId, {
    skip: !canRead || !selectedRoleId,
  });
  const [setRoleAccess] = useSetRoleAccessMutation();
  const [setLauncherApp] = useSetLauncherAppMutation();
  const [setDocumentTypeAccess] = useSetDocumentTypeAccessMutation();
  const [createRole, { isLoading: creatingRole }] = useCreateRoleMutation();
  const [updateRole, { isLoading: updatingRole }] = useUpdateRoleMutation();
  const [deleteRole] = useDeleteRoleMutation();
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleOpen, setNewRoleOpen] = useState(false);
  const [newRoleError, setNewRoleError] = useState('');
  const [roleDraft, setRoleDraft] = useState(null);
  const [editRoleError, setEditRoleError] = useState('');
  const [importDraft, setImportDraft] = useState(null);
  const [importError, setImportError] = useState('');

  const accessByApp = useMemo(
    () => Object.fromEntries((access?.apps || []).map((a) => [a.code, a])),
    [access],
  );

  const q = roleSearch
    .toLowerCase()
    .replace(/[_:-]+/g, ' ')
    .trim();
  const filteredRoles = roles.filter((r) =>
    `${r.name} ${r.description || ''}`
      .toLowerCase()
      .replace(/[_:-]+/g, ' ')
      .includes(q),
  );
  const selectedRole = roles.find((r) => r.id === selectedRoleId);
  const catalogueApps = catalogue?.apps ?? [];
  const frontendRoutes = groupFrontendRoutes(
    catalogueApps.map(({ code }) => code),
    appForPath,
    access?.role?.frontend_route_restrictions,
  );
  const isProtected = Boolean(access?.protected);
  const canEditSelectedRole = canEditRole && !isProtected
    && !['ADMIN', 'SUPERADMIN'].includes(selectedRole?.name);
  const importSources = roles.filter((role) => role.id !== importDraft?.target.id
    && !['ADMIN', 'SUPERADMIN'].includes(role.name));

  const importPermissions = async (event) => {
    event.preventDefault();
    if (busyKey || !importSources.some((role) => role.id === importDraft?.sourceId)) return;
    const { target, sourceId } = importDraft;
    setBusyKey('import');
    setImportError('');
    try {
      const result = await setRoleAccess({ roleId: target.id, source_role_id: sourceId }).unwrap();
      setImportDraft(null);
      if (result.changed && (user.roleId ?? user.role_id) === target.id) void refresh();
      toast.success(result.changed
        ? `Permissions imported into ${humanize(target.name)}`
        : 'The roles already have matching permissions');
    } catch (error) {
      setImportError(error?.data?.message?.message || error?.data?.message || "Couldn't import permissions");
    } finally {
      setBusyKey(null);
    }
  };

  const save = async (key, body, label) => {
    setBusyKey(key);
    try {
      const res = await setRoleAccess({ roleId: selectedRoleId, ...body }).unwrap();
      const changed = (res?.added || 0) + (res?.removed || 0);
      toast.success(changed ? label : 'Already set — nothing changed');
    } catch (e) {
      const d = e?.data;
      toast.error(d?.message?.message || d?.message || d?.detail || "Couldn't update access");
    } finally {
      setBusyKey(null);
    }
  };

  const setApp = (app, level) =>
    save(
      app.code,
      { apps: { [app.code]: level } },
      `${app.name}: ${LEVEL_LABEL[level]} for every document`,
    );
  const setPart = (part, level) =>
    save(part.key, { parts: { [part.key]: level } }, `${part.name}: ${LEVEL_LABEL[level]}`);

  const toggleLauncherApp = async (app, enabled) => {
    setBusyKey(`launcher:${app.code}`);
    try {
      await setLauncherApp({ roleId: selectedRoleId, code: app.code, enabled }).unwrap();
      if ((user.roleId ?? user.role_id) === selectedRoleId) void refresh();
      toast.success(enabled ? `${app.name} shown on launcher` : `${app.name} hidden from launcher`);
    } catch (error) {
      toast.error(error?.data?.message || "Couldn't update app access");
    } finally {
      setBusyKey(null);
    }
  };

  const changeDocumentType = async (type, level) => {
    setBusyKey(type.id);
    try {
      await setDocumentTypeAccess({ roleId: selectedRoleId, typeId: type.id, level }).unwrap();
      if ((user.roleId ?? user.role_id) === selectedRoleId) void refresh();
      toast.success(`Updated access for ${type.name}`);
    } catch (error) {
      toast.error(error?.data?.message || "Couldn't update document type access");
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateRole = async (e) => {
    e.preventDefault();
    if (!newRoleName.trim()) return setNewRoleError('Give the role a name.');
    try {
      const data = await createRole({ name: newRoleName.trim() }).unwrap();
      toast.success(`Role "${data.name || newRoleName}" created`);
      setRoleSearch('');
      setNewRoleName('');
      setNewRoleOpen(false);
      setSelectedRoleId(data.id);
    } catch (err) {
      toast.error(err?.data?.message || err?.data?.detail || 'Failed to create role');
    }
  };

  const openRoleEditor = (role) => {
    setEditRoleError('');
    setRoleDraft({ id: role.id, name: role.name, description: role.description ?? '' });
  };

  const handleUpdateRole = async (e) => {
    e.preventDefault();
    if (!roleDraft || updatingRole) return;

    const name = roleDraft.name.trim();
    if (!name) {
      setEditRoleError('Give the role a name.');
      return;
    }
    if (['ADMIN', 'SUPERADMIN'].includes(name.toUpperCase())) {
      setEditRoleError('This name is reserved for an administrator role.');
      return;
    }

    try {
      await updateRole({
        id: roleDraft.id,
        name,
        description: roleDraft.description.trim(),
      }).unwrap();
      toast.success('Role updated');
      setRoleSearch('');
      setRoleDraft(null);
    } catch (err) {
      const message = err?.data?.message || err?.data?.detail;
      setEditRoleError(Array.isArray(message) ? message.join(' ') : message || 'Failed to update role.');
    }
  };

  const handleDeleteRole = async (role) => {
    if (!(await appConfirm(`Delete role "${humanize(role.name)}"? People in it lose all access.`)))
      return;
    try {
      await deleteRole(role.id).unwrap();
      toast.success(`Role "${humanize(role.name)}" deleted`);
      setSelectedRoleId(null);
    } catch (err) {
      toast.error(err?.data?.message || err?.data?.detail || 'Failed to delete role');
    }
  };

  if (!canRead) return <AdminAccessDenied crumb="Roles & permissions" />;

  return (
    <Page>
      <style>{CSS}</style>
      <PageHeader
        crumbs={adminCrumbs('Roles & permissions')}
        title="Roles & permissions"
        subtitle="Choose which apps appear on the launcher and set module and document permissions for each role."
        actions={
          canAssign && (
            <Button
              variant="primary"
              icon={Plus}
              onClick={() => setNewRoleOpen(true)}
              data-testid="new-role-btn"
            >
              New role
            </Button>
          )
        }
      />

      <div className="adm-split">
        <Card
          title="Roles"
          subtitle={roles.length ? plural(roles.length, 'role') : undefined}
          flush
          className="adm-sticky adm-roles-sidebar"
        >
          <div className="adm-roles-search">
            <Field label="Search roles" htmlFor="roles-search">
              <TextInput
                id="roles-search"
                type="search"
                placeholder="Search roles…"
                value={roleSearch}
                onChange={(e) => setRoleSearch(e.target.value)}
              />
            </Field>
          </div>
          {loadingRoles && roles.length === 0 ? (
            <div className="adm-list">
              {[1, 2, 3].map((i) => (
                <div key={i} className="adm-list__item">
                  <div className="adm-skel" style={{ width: '70%' }} />
                </div>
              ))}
            </div>
          ) : roles.length === 0 ? (
            <EmptyState
              icon={ShieldCheck}
              title="No roles yet"
              text="Create a role to start granting access."
            />
          ) : (
            <div className="adm-list adm-roles-list" role="listbox" aria-label="Roles">
              {filteredRoles.length === 0 && (
                <p className="adm-section__desc" role="status" style={{ padding: 16 }}>
                  No roles match your search.
                </p>
              )}
              {filteredRoles.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  role="option"
                  aria-selected={selectedRoleId === r.id}
                  aria-current={selectedRoleId === r.id}
                  className="adm-list__item"
                  data-testid={`role-item-${r.name}`}
                  onClick={() => setSelectedRoleId(r.id)}
                >
                  <span className="inos-icon-tile inos-icon-tile--sm">
                    <ShieldCheck aria-hidden />
                  </span>
                  <span style={{ minWidth: 0, flex: 1 }}>
                    <span className="adm-list__name" style={{ display: 'block' }}>
                      {humanize(r.name)}
                    </span>
                    <span className="adm-list__sub" style={{ display: 'block' }}>
                      {r.description || (r.scope === 'PROJECT' ? 'Project role' : 'Custom role')}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </Card>

        {!selectedRole ? (
          <Card>
            <EmptyState
              icon={ShieldCheck}
              title="Select a role"
              text="Pick a role on the left to set what it can do."
            />
          </Card>
        ) : (
          <div style={{ display: 'grid', gap: 16, minWidth: 0 }}>
            <Card
              title={humanize(selectedRole.name)}
              subtitle={
                selectedRole.description ||
                'Set an access level per app. Expand an app to fine-tune individual documents.'
              }
              actions={
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  {isProtected && (
                    <Pill
                      tone="brand"
                      title="Administrators always keep full access to users, roles and permissions"
                    >
                      <Lock size={12} aria-hidden /> Administrator
                    </Pill>
                  )}
                  {canEditSelectedRole && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Pencil}
                      onClick={() => openRoleEditor(selectedRole)}
                      data-testid="edit-role-btn"
                    >
                      Edit role
                    </Button>
                  )}
                  {canAssign && !isProtected && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={Boolean(busyKey) || !access || !roles.some((role) =>
                        role.id !== selectedRoleId && !['ADMIN', 'SUPERADMIN'].includes(role.name))}
                      onClick={() => {
                        setImportError('');
                        setImportDraft({ target: selectedRole, sourceId: '' });
                      }}
                    >
                      Import permissions
                    </Button>
                  )}
                  {canAssign && !isProtected && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Trash2}
                      onClick={() => handleDeleteRole(selectedRole)}
                      data-testid="delete-role-btn"
                    >
                      Delete role
                    </Button>
                  )}
                </div>
              }
            >
              <Legend />
            </Card>

            <Card flush>
              <div
                className="rp-matrix"
                aria-label="App access"
                aria-busy={loadingAccess || undefined}
              >
                <div className="rp-head">
                  <span>App / document</span>
                  <span>Module access level</span>
                </div>
                {catalogueApps.map((app) => {
                  const a = accessByApp[app.code];
                  const expanded = Boolean(open[app.code]);
                  const meaningful = app.parts.filter((p) => p.permissions.length);
                  const groupedRoutes = expanded
                    ? routesByPermissionGroup(meaningful, frontendRoutes.apps.get(app.code))
                    : null;
                  return (
                    <div key={app.code} className="rp-app" data-testid={`rp-app-${app.code}`}>
                      <div className="rp-row rp-row--app">
                        <button
                          type="button"
                          className="rp-toggle"
                          aria-expanded={expanded}
                          onClick={() => setOpen((o) => ({ ...o, [app.code]: !expanded }))}
                          data-testid={`rp-toggle-${app.code}`}
                        >
                          <ChevronRight
                            size={16}
                            className={expanded ? 'rp-chev rp-chev--open' : 'rp-chev'}
                            aria-hidden
                          />
                          <span className="rp-name">
                            <strong>{app.name}</strong>
                            <span className="rp-sub">
                              {app.description} ·{' '}
                              {plural(meaningful.length, 'document/part', 'documents/parts')}
                            </span>
                          </span>
                        </button>
                        {app.launcher && (
                          <label className="rp-launcher">
                            <input
                              type="checkbox"
                              aria-label={`Show ${app.name} on launcher`}
                              checked={Boolean(a?.on_launcher)}
                              disabled={!canManageApps || !a || Boolean(busyKey)
                                || (isProtected && (user.roleName ?? user.role) !== 'SUPERADMIN')}
                              onChange={(event) => toggleLauncherApp(app, event.target.checked)}
                            />
                            App access
                          </label>
                        )}
                        <LevelSelect
                          label={`${app.name} module access level`}
                          testId={`rp-level-${app.code}`}
                          value={a?.level || 'none'}
                          disabled={!canAssign || !a || busyKey === app.code}
                          onChange={(lvl) => setApp(app, lvl)}
                        />
                      </div>
                      {expanded && (
                        <div role="group" aria-label={`${app.name} documents and frontend routes`}>
                          {groupedRoutes.has('project-libraries') && (
                            <section className="px-4 py-2" aria-label="File Manager and Templates">
                              <h3 className="rp-name">File Manager &amp; Templates</h3>
                              <FrontendRouteRestrictions
                                key={selectedRoleId}
                                groupName="File Manager and Templates"
                                paths={groupedRoutes.get('project-libraries')}
                                access={access}
                                canAssign={canAssign}
                                loading={loadingAccess}
                              />
                            </section>
                          )}
                          {meaningful.map((part) => {
                            const pa = a?.parts.find((x) => x.key === part.key);
                            const paths = groupedRoutes.get(part.key);
                            const routesOpen = Boolean(open[part.key]);
                            const PartLabel = paths?.length ? 'button' : 'span';
                            return (
                              <div key={part.key}>
                                <div
                                  className="rp-row rp-row--part"
                                  data-testid={`rp-part-${part.key}`}
                                >
                                  <PartLabel
                                    className={paths?.length ? 'rp-toggle text-left' : 'rp-name'}
                                    {...(paths?.length && {
                                      type: 'button',
                                      'aria-expanded': routesOpen,
                                      onClick: () => setOpen((o) => ({ ...o, [part.key]: !routesOpen })),
                                    })}
                                  >
                                    {paths?.length > 0 && (
                                      <ChevronRight size={16} className={routesOpen ? 'rp-chev rp-chev--open' : 'rp-chev'} aria-hidden />
                                    )}
                                    <span className="rp-name">
                                      <span>
                                        {part.name}
                                        {part.kind === 'document' && (
                                          <span className="rp-tag">Document</span>
                                        )}
                                        {pa?.custom && (
                                          <span
                                            className="rp-tag rp-tag--warn"
                                            title={`Granted individually: ${(pa?.granted || []).join(', ')}`}
                                          >
                                            Custom
                                          </span>
                                        )}
                                      </span>
                                      <span
                                        className="rp-sub"
                                        title={part.permissions.map((p) => p.name).join(', ')}
                                      >
                                        {part.description && `${part.description} · `}
                                        {plural(part.permissions.length, 'permission')}
                                        {paths?.length > 0 && ` · ${plural(paths.length, 'route')}`}
                                      </span>
                                    </span>
                                  </PartLabel>
                                  <LevelSelect
                                    label={`${part.name} access level`}
                                    testId={`rp-level-${part.key}`}
                                    value={pa?.level || 'none'}
                                    available={pa?.available}
                                    disabled={
                                      !canAssign ||
                                      !pa ||
                                      busyKey === part.key ||
                                      busyKey === app.code
                                    }
                                    onChange={(lvl) => setPart(part, lvl)}
                                  />
                                </div>
                                {part.key === 'projects.documents' && catalogue.documentTypes?.length > 0 && (
                                  <details className="rp-route-card">
                                    <summary>Document types</summary>
                                    <p className="rp-route-hint">Each type inherits the Documents access level unless you set a lower limit.</p>
                                    {catalogue.documentTypes.map((type) => (
                                      <label className="rp-document-type" key={type.id}>
                                        <span className="rp-name">
                                          <span>{type.name}</span>
                                          <span className="rp-sub">{type.phaseName}</span>
                                        </span>
                                        <select
                                          className="inos-select rp-level"
                                          aria-label={`${type.name} document access limit`}
                                          value={access?.role.document_type_access?.[type.id] ?? 'inherit'}
                                          disabled={!canAssign || !access || Boolean(busyKey)
                                            || (isProtected && (user.roleName ?? user.role) !== 'SUPERADMIN')}
                                          onChange={(event) => changeDocumentType(type, event.target.value)}
                                        >
                                          <option value="inherit">Inherit Documents access</option>
                                          {ACCESS_LEVELS.filter(({ key }) => key !== 'full').map(({ key, label }) => (
                                            <option key={key} value={key}>{label}</option>
                                          ))}
                                        </select>
                                      </label>
                                    ))}
                                  </details>
                                )}
                                {routesOpen && paths?.length > 0 && (
                                  <FrontendRouteRestrictions
                                    key={selectedRoleId}
                                    groupName={part.name}
                                    paths={paths}
                                    access={access}
                                    canAssign={canAssign}
                                    loading={loadingAccess}
                                  />
                                )}
                              </div>
                            );
                          })}
                          {groupedRoutes.has('other') && (
                            <details className="px-4 py-2">
                              <summary>Other {app.name} routes</summary>
                              <FrontendRouteRestrictions
                                key={selectedRoleId}
                                groupName={app.name}
                                paths={groupedRoutes.get('other')}
                                access={access}
                                canAssign={canAssign}
                                loading={loadingAccess}
                              />
                            </details>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                {catalogue?.apps && frontendRoutes.miscellaneous.length > 0 && (
                  <details className="rp-app px-4 py-3">
                    <summary data-testid="rp-miscellaneous-routes">
                      <strong>Miscellaneous routes</strong>
                      {' · '}{plural(frontendRoutes.miscellaneous.length, 'route')}
                    </summary>
                    <FrontendRouteRestrictions
                      key={selectedRoleId}
                      groupName="Miscellaneous"
                      paths={frontendRoutes.miscellaneous}
                      access={access}
                      canAssign={canAssign}
                      loading={loadingAccess}
                    />
                  </details>
                )}
              </div>
            </Card>
          </div>
        )}
      </div>

      <AdminModal
        open={newRoleOpen}
        as="form"
        onSubmit={handleCreateRole}
        onClose={() => {
          setNewRoleOpen(false);
          setNewRoleError('');
        }}
        busy={creatingRole}
        icon={ShieldCheck}
        title="New role"
        subtitle="Create the role first — then choose its access levels."
        width={460}
        footer={
          <ModalActions
            onCancel={() => setNewRoleOpen(false)}
            submitting={creatingRole}
            submittingLabel="Creating…"
            submitLabel="Create role"
          />
        }
      >
        <Field
          label="Role name"
          required
          htmlFor="nr-name"
          error={newRoleError}
          hint="Short and descriptive, e.g. the job people in it do."
        >
          <TextInput
            id="nr-name"
            autoFocus
            value={newRoleName}
            onChange={(e) => {
              setNewRoleName(e.target.value);
              setNewRoleError('');
            }}
            placeholder="e.g. Site Supervisor"
          />
        </Field>
      </AdminModal>
      <AdminModal
        open={Boolean(importDraft)}
        as="form"
        onSubmit={importPermissions}
        onClose={() => setImportDraft(null)}
        busy={busyKey === 'import'}
        title="Import permissions"
        width={460}
        footer={<ModalActions
          onCancel={() => setImportDraft(null)}
          submitting={busyKey === 'import'}
          disabled={!importDraft?.sourceId || Boolean(busyKey)}
          submitLabel="Replace permissions"
          submittingLabel="Importing…"
        />}
      >
        <p>
          Replace permissions, document type access, and page restrictions for
          {' '}<strong>{humanize(importDraft?.target.name ?? '')}</strong> with those from the source role.
          You can edit access after importing.
        </p>
        <Field label="Source role" required htmlFor="permission-import-source">
          <select
            id="permission-import-source"
            className="inos-select"
            required
            disabled={busyKey === 'import'}
            value={importDraft?.sourceId ?? ''}
            onChange={(event) => {
              setImportDraft({ ...importDraft, sourceId: event.target.value });
              setImportError('');
            }}
          >
            <option value="">Select a role</option>
            {importSources.map((role) => <option key={role.id} value={role.id}>{humanize(role.name)}</option>)}
          </select>
        </Field>
        {importError && <p className="inos-error" role="alert">{importError}</p>}
      </AdminModal>
      <AdminModal
        open={Boolean(roleDraft)}
        as="form"
        onSubmit={handleUpdateRole}
        onClose={() => setRoleDraft(null)}
        busy={updatingRole}
        icon={Pencil}
        title="Edit role"
        width={460}
        footer={
          <ModalActions
            onCancel={() => setRoleDraft(null)}
            submitting={updatingRole}
            submitLabel="Save changes"
          />
        }
      >
        <Field label="Role name" required htmlFor="edit-role-name">
          <TextInput
            id="edit-role-name"
            autoFocus
            maxLength={50}
            disabled={updatingRole}
            value={roleDraft?.name ?? ''}
            onChange={(e) => {
              setRoleDraft({ ...roleDraft, name: e.target.value });
              setEditRoleError('');
            }}
          />
        </Field>
        <Field label="Description" htmlFor="edit-role-description">
          <TextArea
            id="edit-role-description"
            rows={3}
            disabled={updatingRole}
            value={roleDraft?.description ?? ''}
            onChange={(e) => {
              setRoleDraft({ ...roleDraft, description: e.target.value });
              setEditRoleError('');
            }}
          />
        </Field>
        {editRoleError && <p className="inos-error" role="alert">{editRoleError}</p>}
      </AdminModal>
    </Page>
  );
}

const CSS = `
.rp-legend { display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); }
.rp-legend__item { display: grid; gap: 6px; align-content: start; font-size: 13px; color: var(--text-2); line-height: 1.45; }
.rp-legend__item .inos-pill { justify-self: start; }
.rp-head { display: flex; justify-content: space-between; padding: 12px 20px; font-size: 12px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); border-bottom: 1px solid var(--line); }
.rp-app + .rp-app { border-top: 1px solid var(--line); }
.rp-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 12px 20px; }
.rp-row--part { padding-left: 52px; background: var(--sage-50, #f6f8f7); border-top: 1px solid var(--line); }
.rp-toggle { display: flex; align-items: center; gap: 10px; background: none; border: 0; padding: 0; text-align: left; cursor: pointer; min-width: 0; flex: 1; color: inherit; font: inherit; }
.rp-chev { flex-shrink: 0; color: var(--muted); transition: transform .15s; }
.rp-chev--open { transform: rotate(90deg); }
.rp-name { display: grid; gap: 2px; min-width: 0; }
.rp-sub { font-size: 12.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rp-level { width: 230px; flex-shrink: 0; }
.rp-launcher { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
.rp-document-type { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; }
.rp-level[data-level="none"] { color: var(--muted); }
.rp-level[data-level="mixed"] { border-color: #d9a441; }
.rp-tag { display: inline-block; margin-left: 8px; padding: 1px 7px; border-radius: 999px; font-size: 11px; font-weight: 600; background: var(--mist-soft, #eef2f1); color: var(--text-2); vertical-align: 1px; }
.rp-tag--warn { background: #fdf3df; color: #8a5a00; cursor: help; }
.rp-route-card { display: grid; gap: 12px; margin: 12px 20px; padding: 16px; border: 1px solid var(--line); border-radius: 12px; background: var(--sage-50, #f6f8f7); }
.rp-route-hint { margin: 0; color: var(--text-2); font-size: 13px; }
.rp-route-tags { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
.rp-route-tags > li { max-width: 100%; min-width: 0; }
.rp-route-tag { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; min-height: 32px; padding: 4px 10px; border: 1px solid var(--line); border-radius: 999px; background: var(--card, #fff); color: var(--text-2); text-align: left; font-size: 12px; }
.rp-route-tag code { min-width: 0; overflow-wrap: anywhere; }
.rp-route-tag svg { flex-shrink: 0; }
.rp-route-tag[data-blocked="true"] { border-color: #e7a8a8; background: #fce9e9; color: #8d2424; }
button.rp-route-tag { cursor: pointer; }
button.rp-route-tag[aria-disabled="true"] { cursor: wait; }
button.rp-route-tag:not([aria-disabled="true"]):hover { border-color: currentColor; }
button.rp-route-tag:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
@media (max-width: 720px) { .rp-row { flex-wrap: wrap; } .rp-level { width: 100%; } .rp-row--part { padding-left: 20px; } }
`;
