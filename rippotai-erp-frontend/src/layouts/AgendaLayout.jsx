import { useLocation } from 'react-router-dom';
import AppLayout from '@/layouts/AppLayout';
import { useAuth } from '@/context/AuthContext';
import { canUseAgendaPath } from '@/lib/permissions';
import NoAccess from '@/components/permissions/NoAccess';

export default function AgendaLayout() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  return canUseAgendaPath(user, pathname) ? <AppLayout app="agenda" /> : <NoAccess what="Agenda" />;
}
