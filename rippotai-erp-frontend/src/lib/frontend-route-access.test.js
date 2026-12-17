import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canOpenFrontendRoute,
  getFrontendRoutePatterns,
  groupFrontendRoutes,
  setFrontendRouteCatalogue,
} from './frontend-route-access.js';

test('lists protected routes without an available app under Miscellaneous', (t) => {
  const handle = { restrictable: true };
  setFrontendRouteCatalogue([
    { path: '/dashboard', handle },
    { path: '/projects/file-manager', handle },
    { path: '/chats', handle },
    { path: '/internal/*', handle },
    { path: '/login' },
  ]);
  t.after(() => setFrontendRouteCatalogue([]));
  const grouped = groupFrontendRoutes(
    ['dashboard', 'projects'],
    (path) => path === '/chats' || path === '/legacy' ? null : path.split('/')[1],
    ['/chats', '/legacy'],
  );
  assert.deepEqual(grouped.apps.get('dashboard'), ['/dashboard']);
  assert.deepEqual(grouped.apps.get('projects'), ['/projects/file-manager']);
  assert.deepEqual(grouped.miscellaneous, ['/chats', '/internal/*', '/legacy']);
  assert.equal(
    canOpenFrontendRoute({ frontend_route_restrictions: ['/internal/*'] }, '/internal/example'),
    false,
  );
});

test('keeps the route catalogue visible with null or legacy restriction values', (t) => {
  setFrontendRouteCatalogue([{ path: '/chats', handle: { restrictable: true } }]);
  t.after(() => setFrontendRouteCatalogue([]));
  for (const value of [undefined, null, {}, 'not JSON']) {
    assert.deepEqual(groupFrontendRoutes([], () => null, value).miscellaneous, ['/chats']);
    assert.equal(canOpenFrontendRoute({ frontend_route_restrictions: value }, '/chats'), true);
  }
  const saved = '["/chats","/legacy",null]';
  assert.deepEqual(groupFrontendRoutes([], () => null, saved).miscellaneous, ['/chats', '/legacy']);
  assert.equal(canOpenFrontendRoute({ frontend_route_restrictions: saved }, '/chats'), false);
});

const supervisor = {
  role: 'site_supervisor',
  frontend_route_restrictions: [
    '/site-operations/daily-reports/:id/edit',
    '/site-operations/admin-dpr/*',
  ],
};

test('restricts individual routes while preserving sibling routes and access for other roles', () => {
  const edit = '/site-operations/daily-reports/42/edit';
  assert.equal(canOpenFrontendRoute(supervisor, edit), false);
  assert.equal(canOpenFrontendRoute(supervisor, '/site-operations/daily-reports/42'), true);
  assert.equal(canOpenFrontendRoute(supervisor, '/site-operations/daily-reports/new'), true);
  assert.equal(canOpenFrontendRoute({ role: 'admin' }, edit), true);
});

test('matches subtrees and URL variants using React Router matching', () => {
  for (const path of [
    '/site-operations/admin-dpr',
    '/site-operations/admin-dpr/workspace',
    '/SITE-OPERATIONS/%61dmin-dpr/42/?project=1#top',
  ]) {
    assert.equal(canOpenFrontendRoute(supervisor, path), false, path);
  }
  assert.equal(canOpenFrontendRoute(supervisor, '/site-operations/admin-dpr-other'), true);
});

test('catalogues protected pages and blocks only the route React Router matched', (t) => {
  const handle = { restrictable: true };
  setFrontendRouteCatalogue([
    { path: '/login' },
    {
      path: '/tasks',
      children: [
        { index: true, handle },
        { path: ':taskId', handle },
        { path: 'new', handle },
      ],
    },
  ]);
  t.after(() => setFrontendRouteCatalogue([]));

  assert.deepEqual(getFrontendRoutePatterns(), ['/tasks', '/tasks/:taskid', '/tasks/new']);
  const user = { frontend_route_restrictions: ['/tasks/:taskid'] };
  assert.equal(canOpenFrontendRoute(user, '/tasks/42'), false);
  assert.equal(canOpenFrontendRoute(user, '/tasks/new'), true);
  assert.equal(canOpenFrontendRoute(user, '/tasks'), true);
  assert.equal(canOpenFrontendRoute({ frontend_route_restrictions: ['/tasks/*'] }, '/tasks/new'), false);
});

test('File Manager and Templates have separate route restrictions and respect historical aliases', (t) => {
  setFrontendRouteCatalogue([
    { path: '/projects', children: [
      { path: 'file-manager', handle: { restrictable: true } },
      { path: 'templates', handle: { restrictable: true } },
      { path: 'project-files' },
      { path: ':id', handle: { restrictable: true } },
    ] },
  ]);
  t.after(() => setFrontendRouteCatalogue([]));

  for (const pattern of ['/command-center/file-manager', '/command-center/*']) {
    const user = { frontend_route_restrictions: [pattern] };
    assert.equal(canOpenFrontendRoute(user, '/projects/file-manager'), false);
    assert.equal(canOpenFrontendRoute(user, '/projects/templates'), false);
    assert.equal(canOpenFrontendRoute(user, '/projects'), true);
  }
  for (const pattern of ['/projects/file-manager', '/projects/project-files']) {
    const user = { frontend_route_restrictions: [pattern] };
    assert.equal(canOpenFrontendRoute(user, '/projects/file-manager'), false);
    assert.equal(canOpenFrontendRoute(user, '/projects/templates'), true);
  }
  const templatesBlocked = { frontend_route_restrictions: ['/projects/templates'] };
  assert.equal(canOpenFrontendRoute(templatesBlocked, '/projects/templates'), false);
  assert.equal(canOpenFrontendRoute(templatesBlocked, '/projects/file-manager'), true);
  const projectBlocked = { frontend_route_restrictions: ['/projects/:id'] };
  assert.equal(canOpenFrontendRoute(projectBlocked, '/projects/templates'), true);
  assert.equal(canOpenFrontendRoute(projectBlocked, '/projects/file-manager'), true);
});

test('approvals have an independent route and preserve explicit restrictions on the former page', (t) => {
  setFrontendRouteCatalogue([
    { path: '/approvals', children: [{ index: true, handle: { restrictable: true } }] },
    { path: '/settings', children: [{ path: 'my-approvals' }] },
  ]);
  t.after(() => setFrontendRouteCatalogue([]));

  assert.equal(canOpenFrontendRoute({ frontend_route_restrictions: ['/settings/*'] }, '/approvals'), true);
  for (const route of ['/approvals', '/settings/my-approvals']) {
    assert.equal(canOpenFrontendRoute({ frontend_route_restrictions: [route] }, '/approvals'), false);
  }
});

test('Pipeline respects CRM and Projects blocks independently of project IDs', (t) => {
  t.after(() => setFrontendRouteCatalogue([]));
  const handle = { restrictable: true };
  setFrontendRouteCatalogue([
    { path: '/projects/:id', handle },
    { path: '/projects/pipeline', handle },
    { path: '/crm/pipeline' },
  ]);
  const allowed = (pattern) =>
    canOpenFrontendRoute({ frontend_route_restrictions: [pattern] }, '/projects/pipeline?deal=7');
  for (const prefix of ['/crm', '/projects']) {
    for (const suffix of ['/pipeline', '/pipeline/*', '/*']) {
      assert.equal(allowed(prefix + suffix), false, prefix + suffix);
    }
  }
  assert.equal(allowed('/projects/:id'), true);
});
