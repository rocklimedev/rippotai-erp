import { authRoutes } from './routes/auth.routes';
import { dashboardRoutes } from './routes/dashboard.routes';
import { approvalsRoutes } from './routes/approvals.routes';

import { projectsRoutes } from './routes/projects.routes';

import { agendaRoutes } from './routes/agenda.routes';
import { calendarRoutes } from './routes/calendar.routes';
import { tasksRoutes } from './routes/tasks.routes';
import { settingsRoutes } from './routes/settings.routes';
import { clientRoutes } from './routes/client.routes';
import { redirectRoutes } from './routes/redirect.routes';
import { materialsRoutes } from './routes/materials.routes';
import { quotationRoutes } from './routes/quotation.routes';
import { siteOperationsRoutes } from './routes/site-operations.routes';
import { designStudioRoutes } from './routes/design-studio.routes';
import { adminConsoleRoutes } from './routes/admin-console.routes';
import { crmRoutes } from './routes/crm.routes';
import ledgerRoutes from './routes/ledger.routes';
import { commandCenterRoutes } from './routes/command-center.routes';
import { automationRoutes } from './routes/automation.routes';
import inventoryRoutes from './routes/inventory.routes';
import { workspaceRoutes } from './routes/workspace.routes';
import AppLayout from '@/layouts/AppLayout';
import AppDashboard from '@/components/dashboard/AppDashboard';
import LocationRedirect from './LocationRedirect';
import { flowRedirectRoutes } from './routes/flow-redirects.routes';
import UploadDocListPage from '@/components/projects/upload-docs/UploadDocListPage';
import DrawingProjectListPage from '@/components/projects/upload-docs/DrawingProjectListPage';
import ProjectDocumentsPage from '@/components/projects/upload-docs/ProjectDocumentsPage';
import { PreDesignList, PreDesignProject } from '@/components/projects/upload-docs/PreDesignPages';
import MaterialPalettePage from '@/components/projects/upload-docs/MaterialPalettePage';
import MaterialPaletteWorkspace from '@/components/material-palette/MaterialPaletteWorkspace';
import ConsentFormPage from '@/components/projects/upload-docs/ConsentFormPage';
import DocumentView from '@/pages/documents/DocumentView';
import DrawingsView from '@/pages/documents/DrawingsView';
import DrawingsRegister from '@/pages/design-studio/DrawingsRegister';

// Uploaded drawings / documents open inside the app the user is working in.
const RECORD_PAGES = [
  { path: 'documents/:id', element: <DocumentView /> },
  { path: 'drawings/:id', element: <DrawingsView /> },
];

// Flow pages that live directly under the Design / Build apps (FLOW-SPEC).
const FLOW_PAGES = {
  design: [
    { path: 'dock', element: <DrawingsRegister /> },
    { path: 'pre-design', element: <PreDesignList /> },
    { path: 'pre-design/:projectId', element: <PreDesignProject /> },
    { path: 'project-documents', element: <ProjectDocumentsPage /> },
    { path: 'project-documents/:projectId', element: <ProjectDocumentsPage /> },
    { path: 'contract', element: <UploadDocListPage key="contract" docKey="contract" /> },
    { path: 'design', element: <UploadDocListPage key="design" docKey="design" /> },
    { path: 'material-palette', element: <MaterialPalettePage /> },
    { path: 'material-palette/workspace', element: <MaterialPaletteWorkspace /> },
    { path: 'material-palette/:projectId/workspace', element: <MaterialPaletteWorkspace /> },
    {
      path: 'working-drawings',
      element: <DrawingProjectListPage key="working-drawings" docKey="working-drawings" />,
    },
    {
      path: 'tender-drawings',
      element: <DrawingProjectListPage key="tender-drawings" docKey="tender-drawings" />,
    },
    ...RECORD_PAGES,
  ],
  build: [
    { path: 'agreement', element: <UploadDocListPage key="agreement" docKey="agreement" /> },
    { path: 'consent-form', element: <ConsentFormPage /> },
    ...RECORD_PAGES,
  ],
};

// Order matters only for readability here — react-router matches on
// specificity, not array order, so new domains can be added anywhere.
const masterRoutes = [
  ...['design', 'build'].map((app) => ({
    type: 'layout',
    path: `/${app}`,
    layout: AppLayout,
    layoutProps: { app },
    blockRoles: ['client'],
    dynamicSections: { appKey: app },
    children: [{ index: true, element: <AppDashboard appKey={app} /> }, ...FLOW_PAGES[app]],
  })),
  ...flowRedirectRoutes,
  ...authRoutes,
  ...dashboardRoutes,
  ...approvalsRoutes,

  ...commandCenterRoutes,

  ...projectsRoutes,
  ...automationRoutes,
  ...agendaRoutes,
  ...calendarRoutes,
  ...tasksRoutes,
  ...redirectRoutes,
  ...settingsRoutes,
  ...clientRoutes,
  ...materialsRoutes,
  ...quotationRoutes,
  ...siteOperationsRoutes,
  ...inventoryRoutes,
  ...designStudioRoutes,
  ...ledgerRoutes,
  ...crmRoutes,
  ...adminConsoleRoutes,
  ...workspaceRoutes,
];

const groupedHomes = {
  '/design-studio': '/design',
  '/crm': '/design',
  '/ledger': '/build',
  '/inventory': '/build',
  '/procurement': '/build',
  '/site-operations': '/build',
};

export default masterRoutes.map((route) => {
  const to = groupedHomes[route.path];
  if (!to || !route.children) return route;
  return {
    ...route,
    children: route.children.map((child) =>
      child.index ? { ...child, element: <LocationRedirect to={to} /> } : child,
    ),
  };
});
