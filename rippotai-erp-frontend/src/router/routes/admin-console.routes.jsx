import UsersSettings from '@/pages/settings/UserSettings';
import ApprovalQueue from '@/pages/approvals/ApprovalQueue';
import RolesPermissions from '@/pages/settings/RolesPermissions';
import SuperAdmin from '@/pages/settings/SuperAdmin';
import TermsSettings from '@/pages/settings/TermsSettings';
import EstimateSignature from '@/pages/settings/EstimateSignature';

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
        'project-structure',
        'estimate-signature',
        'terms-and-conditions',
        'super-admin',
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
        element: <DocumentTypes />,
      },

      {
        path: 'project-structure',
        element: <ProjectStructure />,
      },

      {
        path: 'estimate-signature',
        element: <EstimateSignature />,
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
        path: 'super-admin',
        element: <SuperAdmin />,
      },

      {
        path: 'company-profile',
        element: <CompanyProfile />,
      },
    ],
  },
];
