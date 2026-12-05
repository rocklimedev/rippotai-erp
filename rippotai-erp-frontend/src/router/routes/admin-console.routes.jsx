import UsersSettings from '@/pages/settings/UserSettings';
import ApprovalQueue from '@/pages/approvals/ApprovalQueue';
import RolesPermissions from '@/pages/settings/RolesPermissions';
import TermsSettings from '@/pages/settings/TermsSettings';
import LocationRedirect from '../LocationRedirect';

import AppLayout from '@/layouts/AppLayout';
import ClientSettings from '../../pages/settings/ClientSettings';
import DocumentTypes from '../../pages/documents/DocumentTypes';
import ProjectPhases from '../../pages/projects/ProjectPhases';
import ProjectStructure from '../../pages/projects/ProjectStructure';

import AdminOverview from '@/pages/settings/AdminOverview';
import CompanyProfile from '@/pages/settings/CompanyProfile';
import BoqCategories from '@/pages/settings/BoqCategories';
import VendorsDashboard from '@/pages/vendors/VendorsDashboard';

export const adminConsoleRoutes = [
  {
    type: 'layout',
    path: '/console',
    layout: AppLayout,

    layoutProps: {
      app: 'adminConsole',
    },

    // Dynamic sections such as:
    // Edit Dashboard
    // Activity
    // Roles & Permissions
    // are handled by AppLayout.
    dynamicSections: {
      appKey: 'adminConsole',

      exclude: [
        'users',
        'clients',
        'roles-permissions',
        'approval-queue',
        'project-phases',
        'document-types',
        'drawing-categories',
        'project-structure',
        'estimate-signature',
        'terms-and-conditions',
        'company-profile',
        'boq-categories',
        'vendor-database',
      ],
    },

    blockRoles: ['client'],

    children: [
      // =========================================================
      // ADMIN CONSOLE DASHBOARD
      // =========================================================

      {
        index: true,
        element: <AdminOverview />,
      },

      // =========================================================
      // WORKSPACE
      // =========================================================

      {
        path: 'clients',
        element: <ClientSettings />,
      },

      {
        path: 'users',
        element: <UsersSettings />,
      },

      {
        path: 'roles-permissions',
        element: <RolesPermissions />,
      },
      { path: 'approval-queue', element: <ApprovalQueue /> },

      {
        path: 'project-phases',
        element: <ProjectPhases />,
      },

      {
        path: 'document-types',
        element: <DocumentTypes key="document-types" />,
      },
      {
        path: 'drawing-categories',
        element: <DocumentTypes key="drawing-categories" drawingCategories />,
      },

      {
        path: 'project-structure',
        element: <ProjectStructure />,
      },

      {
        path: 'estimate-signature',
        element: <LocationRedirect to="/settings/my-approvals/estimate-signature" />,
      },
      {
        path: 'boq-categories',
        element: <BoqCategories />,
      },
      {
        path: 'vendor-database',
        element: <VendorsDashboard title="Vendor List Database" />,
      },

      // =========================================================
      // ADMINISTRATION
      // =========================================================

      {
        path: 'terms-and-conditions',
        element: <TermsSettings />,
      },

      {
        path: 'company-profile',
        element: <CompanyProfile />,
      },
    ],
  },
];
