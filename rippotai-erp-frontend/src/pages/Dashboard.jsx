import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, ClipboardList } from 'lucide-react';
import { dashboardRefreshOptions, useGetAppBadgesQuery } from '@/api/reports/dashboard.api';
import { useAuth } from '@/context/AuthContext';
import { MODULE_ICONS } from '@/components/icons/ModuleIcons';
import { APP_META, LANDING_ORDER } from '@/config/appNav';
import {
  canAccessMyApprovals,
  canAccessMySubmissions,
  canOpenApp,
  canUseDocumentRoute,
} from '@/lib/permissions';
import GlobalTopBar from '@/components/shell/GlobalTopBar';
import { useRecent } from '@/components/shell/recent';
import {
  approvalPath,
  useGetMyApprovalsQuery,
  useGetMySubmissionsQuery,
  useMyApprovalsCount,
} from '@/api/doc-flow/approvals.api';
import { submissionLabel } from '@/pages/approvals/MySubmissions';
import { usePollingInterval } from '@/hooks/use-polling-interval';
import '../components/shell/shell.css';

const BADGE_MAP = {
  build: 'boq',
  calendar: 'calendar',
};

// One line under each tile so new team members know where things live.
const APP_BLURB = {
  projects: 'Workspaces & Planner',
  design: 'CRM, Setup & Design Studio',
  build: 'Procurement, Ledger & Site',
  tasks: 'Your To-Dos',
  calendar: 'Visits & Meetings',
  agenda: 'Tasks & Events',
  commandCenter: 'Live Portfolio View',
  adminConsole: 'Users, Roles, Setup',
  automation: 'Rules & Escalations',
};

function greeting(d = new Date()) {
  const h = d.getHours();
  if (h < 12) return 'Good Morning';
  if (h < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function ContinueWorking() {
  const { project, docs } = useRecent();
  const recentDocs = docs.slice(0, 3);
  if (!project && !recentDocs.length) return null;
  return (
    <section className="inos-continue" data-testid="continue-working" aria-label="Continue Working">
      <h2>Continue Working</h2>
      <div className="inos-continue__chips">
        {project && (
          <Link
            to={project.to}
            className="inos-chip"
            title={project.label}
            data-testid="continue-project"
          >
            <ArrowUpRight size={14} aria-hidden />
            <span>{project.label}</span>
          </Link>
        )}
        {recentDocs.map((d) => (
          <Link
            key={d.to}
            to={d.to}
            className="inos-chip"
            title={[d.type, d.label].filter(Boolean).join(' · ')}
            data-testid="continue-document"
          >
            <ArrowUpRight size={14} aria-hidden />
            <span>{d.code || d.label}</span>
            {d.code && d.code !== d.label ? (
              <small>{d.label}</small>
            ) : !d.code && d.type && d.type !== d.label ? (
              <small>{d.type}</small>
            ) : null}
          </Link>
        ))}
      </div>
    </section>
  );
}

function PendingApprovals() {
  const { user } = useAuth();
  const allowed = canAccessMyApprovals(user);
  const count = useMyApprovalsCount(!allowed);
  const show = allowed && count > 0;
  const pollingInterval = usePollingInterval(60_000, show);
  const { currentData } = useGetMyApprovalsQuery(undefined, {
    skip: !show,
    pollingInterval,
    refetchOnMountOrArgChange: 60,
    refetchOnFocus: true,
  });
  if (!show) return null;
  const items = Array.isArray(currentData)
    ? currentData.filter((item) => item.can_decide).slice(0, 3)
    : [];
  return (
    <section className="inos-continue" aria-labelledby="home-pending-approvals">
      <div className="inos-home-approvals__header">
        <h2 id="home-pending-approvals">
          Pending Approvals <span>{count}</span>
        </h2>
        <Link to="/approvals" className="inos-chip" data-testid="continue-approvals">
          <CheckCircle2 size={15} aria-hidden />
          Open Approvals Queue
        </Link>
      </div>
      {items.length > 0 && (
        <ul className="inos-home-approvals__items">
          {items.map((item) => {
            const path = approvalPath(item);
            const destination = canUseDocumentRoute(user, path) ? path : '/approvals';
            return (
              <li key={`${item.type}:${item.id}`}>
                <Link to={destination}>
                  <span>
                    <strong>{item.name || item.type_label}</strong>
                    <small>
                      {[item.type_label, item.project_name].filter(Boolean).join(' · ')}
                    </small>
                  </span>
                  <ArrowUpRight size={15} aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function RecentSubmissions() {
  const { user } = useAuth();
  const allowed = canAccessMySubmissions(user);
  const pollingInterval = usePollingInterval(60_000, allowed);
  const { currentData } = useGetMySubmissionsQuery(user?.id, {
    skip: !allowed,
    pollingInterval,
    refetchOnMountOrArgChange: 60,
    refetchOnFocus: true,
  });
  if (!allowed) return null;
  return (
    <section className="inos-continue" aria-labelledby="home-submissions">
      <div className="inos-home-approvals__header">
        <h2 id="home-submissions">
          My Submissions {currentData && <span>{currentData.length}</span>}
        </h2>
        <Link to="/submissions" className="inos-chip" data-testid="continue-submissions">
          <ClipboardList size={15} aria-hidden />
          Open Submissions Queue
        </Link>
      </div>
      {!!currentData?.length && (
        <ul className="inos-home-approvals__items">
          {currentData.slice(0, 3).map((item) => {
            const path = approvalPath(item);
            return (
              <li key={`${item.type}:${item.id}`}>
                <Link to={canUseDocumentRoute(user, path) ? path : '/submissions'}>
                  <span>
                    <strong>{item.name || item.code || item.type_label}</strong>
                    <small>
                      {[item.type_label, item.project_name, submissionLabel(item.status)]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </span>
                  <ArrowUpRight size={15} aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: badges = {} } = useGetAppBadgesQuery(user?.id, {
    ...dashboardRefreshOptions,
    skip: !user?.id,
  });

  useEffect(() => {
    document.title = 'Home · INOS';
  }, []);

  const firstName = (user?.name || '').split(' ')[0];
  const today = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="inos-launcher" data-testid="landing-page">
      <GlobalTopBar app="dashboard" />

      <main className="inos-launcher__main">
        <div className="inos-launcher__hello">
          <nav className="inos-crumbs" aria-label="Breadcrumb">
            <ol>
              <li>
                <span aria-current="page">Home</span>
              </li>
            </ol>
          </nav>
          <h1>
            {greeting()}
            {firstName ? `, ${firstName}` : ''}
          </h1>
          <p>{today}</p>
        </div>

        <nav data-testid="app-grid" className="inos-launcher__grid" aria-label="Apps">
          {LANDING_ORDER.filter((key) => canOpenApp(user, key)).map((key) => {
            const Icon = MODULE_ICONS[key];
            const meta = APP_META[key];
            const bkey = BADGE_MAP[key];
            const badge = bkey ? badges[bkey] || 0 : 0;
            return (
              <button
                key={key}
                type="button"
                data-testid={`app-card-${key}`}
                onClick={() => navigate(meta.base)}
                className="inos-app"
              >
                <span className="inos-app__tile">
                  <div>
                    <Icon />
                  </div>
                  {badge > 0 && (
                    <span data-testid={`app-badge-${key}`} className="inos-app__badge">
                      {badge}
                    </span>
                  )}
                </span>
                <span data-testid={`app-label-${key}`} className="inos-app__name">
                  {meta.name}
                </span>
                {APP_BLURB[key] && <span className="inos-app__desc">{APP_BLURB[key]}</span>}
              </button>
            );
          })}
        </nav>

        <PendingApprovals />
        <RecentSubmissions />
        <ContinueWorking />
      </main>
    </div>
  );
}
