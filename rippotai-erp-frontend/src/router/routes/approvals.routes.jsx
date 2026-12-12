import AppLayout from '@/layouts/AppLayout';
import MyApprovals from '@/pages/approvals/MyApprovals';
import MySubmissions from '@/pages/approvals/MySubmissions';
import NoAccess from '@/components/permissions/NoAccess';
import { useAuth } from '@/context/AuthContext';
import { canAccessMyApprovals, canAccessMySubmissions } from '@/lib/permissions';

function ApprovalsPage() {
  const { user } = useAuth();
  return canAccessMyApprovals(user) ? <MyApprovals /> : <NoAccess what="Approvals" />;
}

function SubmissionsPage() {
  const { user } = useAuth();
  return canAccessMySubmissions(user) ? <MySubmissions /> : <NoAccess what="Submissions" />;
}

export const approvalsRoutes = [
  {
    type: 'layout',
    path: '/approvals',
    layout: AppLayout,
    layoutProps: { app: 'auto' },
    children: [{ index: true, element: <ApprovalsPage /> }],
  },
  {
    type: 'layout',
    path: '/submissions',
    layout: AppLayout,
    layoutProps: { app: 'auto' },
    children: [{ index: true, element: <SubmissionsPage /> }],
  },
];
