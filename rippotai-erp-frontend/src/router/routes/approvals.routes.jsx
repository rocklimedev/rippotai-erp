import AppLayout from '@/layouts/AppLayout';
import MyApprovals from '@/pages/approvals/MyApprovals';

export const approvalsRoutes = [
  {
    type: 'layout',
    path: '/approvals',
    layout: AppLayout,
    layoutProps: { app: 'auto' },
    blockRoles: ['client', 'CLIENT'],
    children: [{ index: true, element: <MyApprovals /> }],
  },
];
