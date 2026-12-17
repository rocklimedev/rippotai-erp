import { normalizeView } from '../components/projects/plannerModel.js';

const create = (id, name, route, prefixes = [], extra = {}) => ({
  id,
  name,
  action: 'create',
  route,
  createRoute: route,
  prefixes,
  ...extra,
});
// A flow page (Pre Design, upload-type documents, registers) — opened, not created.
const page = (id, name, route) => ({
  id,
  name,
  action: 'page',
  route,
  createRoute: route,
  prefixes: [route],
});

export const DOCUMENT_SEQUENCE = [
  create('client-brief', 'Client Brief', '/crm/forms/project-brief', [
    '/crm/brief',
    '/crm/forms/project-brief',
  ]),
  create('site-recce', 'Site Recce', '/crm/forms/site-reki', [
    '/crm/recce',
    '/crm/forms/site-reki',
  ]),
  create('scope-of-work', 'Scope of Work', '/crm/forms/scope-of-work', [
    '/crm/scope-of-work',
    '/crm/forms/scope-of-work',
  ]),
  page('pre-design', 'Pre Design', '/design/pre-design'),
  page('contract', 'Contract', '/design/contract'),
  create('payment-schedule', 'Payment Schedule', '/ledger/forms/payment-schedule', [
    '/ledger/payment-schedule',
    '/ledger/forms/payment-schedule',
  ]),
  create('plan-of-action', 'Plan of Action', '/crm/forms/plan-of-action', [
    '/crm/plan-of-action',
    '/crm/forms/plan-of-action',
  ]),
  create(
    'planner-consultancy',
    'Project Planner Design',
    '/projects/planner/create',
    ['/projects/planner'],
    { view: 'Design' },
  ),
  create('planner-pmc', 'Project Planner Build', '/projects/planner/create', [], {
    view: 'Build',
  }),
  create('planner-procurement', 'Project Planner Procurement', '/projects/planner/create', [], {
    view: 'Procurement',
  }),
  page('design', 'Design', '/design/design'),
  page('material-palette', 'Material Palette', '/design/material-palette'),
  page('tender-drawings', 'Tender Drawings', '/design/tender-drawings'),
  page('agreement', 'Agreement', '/build/agreement'),
  create(
    'material-procurement-sheet',
    'Procurement Sheet',
    '/procurement/material-procurement/new',
    ['/procurement/material-procurement'],
  ),
  create(
    'boq-vendor-comparison',
    'Vendor Comparison Sheet',
    '/procurement/vendors/rate-comparison/new',
    ['/procurement/vendors/rate-comparison'],
  ),
  create('boq', 'BOQ', '/ledger/boq/new', ['/ledger/boq']),
  create('purchase-order', 'Purchase Order', '/procurement/purchase-orders/new', [
    '/procurement/purchase-orders',
  ]),
  create('work-order', 'Work Order', '/procurement/work-order/new', ['/procurement/work-order']),
  create('delivery-challan', 'Delivery Challan', '/procurement/delivery-challans/new', [
    '/procurement/delivery-challans',
  ]),
  page('working-drawings', 'Working Drawings', '/design/working-drawings'),
  create('quality-check-list', 'Checklist', '/site-operations/checklists/workspace', [
    '/site-operations/checklists/workspace',
    '/site-operations/checklists',
  ]),
  page(
    'architect-site-visit-schedule',
    'Architect Site Visit Schedule',
    '/site-operations/visit-assignments',
  ),
  page('snag-list', 'Snag List', '/site-operations/snag-lists'),
  create(
    'site-inventory-register',
    'Site Inventory',
    '/inventory/site-inventory/transactions/new',
    ['/inventory/site-inventory'],
  ),
  create('daily-progress-report', 'Daily Site Report', '/site-operations/daily-reports/new', [
    '/site-operations/daily-reports',
  ]),
];

const listRoutes = {
  'client-brief': '/crm/brief/all',
  'site-recce': '/crm/recce/all',
  'scope-of-work': '/crm/scope-of-work/all',
  'planner-consultancy': '/projects/planner/list',
  'planner-pmc': '/projects/planner/list',
  'planner-procurement': '/projects/planner/list',
  'payment-schedule': '/ledger/payment-schedule/all',
  'plan-of-action': '/crm/plan-of-action/all',
  'material-procurement-sheet': '/procurement/material-procurement/list',
  'boq-vendor-comparison': '/procurement/vendors/rate-comparison',
  boq: '/ledger/boq/all',
  'purchase-order': '/procurement/purchase-orders',
  'work-order': '/procurement/work-order/all',
  'delivery-challan': '/procurement/delivery-challans',
  'quality-check-list': '/site-operations/checklists',
  'site-inventory-register': '/inventory/site-inventory/all',
  'daily-progress-report': '/site-operations/daily-reports',
};
DOCUMENT_SEQUENCE.forEach((item) => {
  if (listRoutes[item.id]) item.route = listRoutes[item.id];
});

// [Record context type, source in the project hub, existing view, existing workspace]
const records = {
  'client-brief': ['client-brief', 'client-brief', '/crm/brief/:id', '/crm/brief/:id/edit'],
  'site-recce': ['site-recce', 'site-recce', '/crm/recce/:id', '/crm/recce/:id/edit'],
  'scope-of-work': [
    'scope-of-work',
    'scope-of-work',
    '/crm/scope-of-work/:id',
    '/crm/forms/scope-of-work/:id/edit',
  ],
  contract: ['document', 'contract', '/design/documents/:id'],
  'payment-schedule': [
    'payment-schedule',
    'payment-schedule',
    '/ledger/payment-schedule/:id',
    '/ledger/forms/payment-schedule/:id/edit',
  ],
  'plan-of-action': [
    'plan-of-action',
    'plan-of-action',
    '/crm/plan-of-action/:id',
    '/crm/forms/plan-of-action/:id/edit',
  ],
  'planner-consultancy': ['project-planner', 'planner-consultancy', '/projects/planner/:id'],
  'planner-pmc': ['project-planner', 'planner-pmc', '/projects/planner/:id'],
  'planner-procurement': ['project-planner', 'planner-procurement', '/projects/planner/:id'],
  design: ['document', 'design', '/design/documents/:id'],
  'tender-drawings': ['drawing', 'tender-drawings', '/design/drawings/:id'],
  agreement: ['document', 'agreement', '/build/documents/:id'],
  'material-procurement-sheet': [
    'procurement-sheet',
    'procurement-sheet',
    '/procurement/material-procurement/:id',
    '/procurement/material-procurement/:id/edit',
  ],
  'boq-vendor-comparison': [
    'vendor-comparison',
    'vendor-comparison',
    '/procurement/vendors/rate-comparison/:id',
    '/procurement/vendors/rate-comparison/:id/edit',
  ],
  boq: ['boq', 'boq', '/ledger/boq/:id'],
  'purchase-order': [
    'purchase-order',
    'purchase-order',
    '/procurement/purchase-orders/:id',
    '/procurement/purchase-orders/:id/edit',
  ],
  'work-order': [
    'work-order',
    'work-order',
    '/procurement/work-order/:id',
    '/procurement/work-order/:id/edit',
  ],
  'delivery-challan': [
    'delivery-challan',
    'delivery-challan',
    '/procurement/delivery-challans/:id',
    '/procurement/delivery-challans/:id/edit',
  ],
  'working-drawings': ['drawing', 'working-drawings', '/design/drawings/:id'],
  'quality-check-list': ['checklist', 'checklist'],
  'snag-list': [
    'snag-list',
    'snag-list',
    '/site-operations/snag-lists/:id',
    '/site-operations/snag-lists/:id/workspace',
  ],
  'site-inventory-register': [
    'site-inventory',
    'site-inventory',
    '/inventory/site-inventory/transactions/:id',
  ],
  'daily-progress-report': [
    'daily-site-report',
    'daily-site-report',
    '/site-operations/daily-reports/:id',
    '/site-operations/daily-reports/:id/edit',
  ],
};

const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

function pathId(pattern, pathname) {
  if (!pattern) return null;
  const [start, end] = pattern.split(':id');
  if (!pathname.startsWith(start) || !pathname.endsWith(end)) return null;
  const id = pathname.slice(start.length, end ? -end.length : undefined);
  return UUID.test(id) ? id : null;
}

export function sequenceRecord(document, pathname, params) {
  const [type, , view, workspace] = records[document?.id] || [];
  const id =
    type === 'checklist' && pathname === document.createRoute
      ? params.get('checklistId')
      : pathId(view, pathname) ||
        pathId(workspace, pathname) ||
        (type === 'boq' ? pathId('/ledger/boq/:id/preview', pathname) : null);
  return id ? { type, id } : null;
}

export function sequenceProject(pathname, params) {
  return (
    pathId('/design/pre-design/:id', pathname) ||
    pathId('/design/material-palette/:id/workspace', pathname) ||
    params.get('projectId') ||
    params.get('project_id') ||
    params.get('projectid') ||
    params.get('project')
  );
}

export function sequenceHubKey(document) {
  return records[document.id]?.[1];
}

export function nextSequenceDestinations(document, projectId, latest) {
  const params = new URLSearchParams({ sequence: document.id, projectId });
  if (document.view) params.set('view', document.view);
  if (document.id === 'site-inventory-register') params.set('project_id', projectId);
  const project = encodeURIComponent(projectId);
  if (document.id === 'pre-design') return [`/design/pre-design/${project}?${params}`];
  if (document.id === 'material-palette')
    return [`/design/material-palette/${project}/workspace?${params}`];
  if (document.id === 'architect-site-visit-schedule') {
    params.set('project', projectId);
    return [`${document.route}?${params}`];
  }
  if (latest && document.id === 'quality-check-list') {
    params.set('checklistId', latest.id);
    return [`${document.createRoute}?${params}`];
  }
  if (latest) {
    const [, , view, workspace] = records[document.id];
    const status = String(latest.status || '').toLowerCase();
    const locked = [
      'approved',
      'archived',
      'cancelled',
      'issued',
      'locked',
      'submitted',
      'void',
    ].includes(status);
    return [!locked && workspace, view]
      .filter(Boolean)
      .map((route) => `${route.replace(':id', encodeURIComponent(latest.id))}?${params}`);
  }
  if (['contract', 'design', 'agreement'].includes(document.id)) {
    params.set('upload', '1');
    return [`${document.route}?${params}`];
  }
  if (document.id.endsWith('-drawings')) {
    params.set('project', projectId);
    params.set('phase', document.id === 'tender-drawings' ? '06_TENDER' : '07_WORKING');
    return [`/design-studio/upload?${params}`];
  }
  if (document.id === 'snag-list') return [`/site-operations/snag-lists/workspace?${params}`];
  return [`${document.createRoute}?${params}`];
}

export const normalizeDocumentName = (value = '') => value.toLowerCase().replace(/[^a-z0-9]/g, '');

export function documentDestination(document, projectId, { create = false } = {}) {
  const params = new URLSearchParams({ sequence: document.id });
  if (projectId) params.set('projectId', projectId);
  if (document.view) params.set('view', document.view);
  const route =
    (create && document.action === 'create' ? document.createRoute : document.route) || '/projects';
  return `${route}?${params}`;
}

export function currentSequenceDocument(pathname, search) {
  const params = new URLSearchParams(search);
  const explicit = DOCUMENT_SEQUENCE.find((item) => item.id === params.get('sequence'));
  if (
    explicit &&
    (pathname === explicit.route ||
      pathname === explicit.createRoute ||
      sequenceRecord(explicit, pathname, params) ||
      (explicit.action === 'page' && pathname.startsWith(`${explicit.route}/`)) ||
      (explicit.id.endsWith('-drawings') && pathname === '/design-studio/upload'))
  )
    return explicit;
  const planner =
    pathname.startsWith('/projects/planner/') &&
    DOCUMENT_SEQUENCE.find((item) => item.view === normalizeView(params.get('view')));
  const back = params.get('back')?.split('?')[0];
  return (
    planner ||
    DOCUMENT_SEQUENCE.find(
      (item) =>
        item.route === pathname ||
        item.createRoute === pathname ||
        (item.action === 'page' && pathname.startsWith(`${item.route}/`)),
    ) ||
    DOCUMENT_SEQUENCE.find((item) => {
      const record = sequenceRecord(item, pathname, params);
      return record && (!['document', 'drawing'].includes(record.type) || back === item.route);
    })
  );
}
