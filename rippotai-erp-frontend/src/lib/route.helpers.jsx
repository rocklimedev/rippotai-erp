import { Navigate, useLocation } from "react-router-dom";
import { canOpenFrontendRoute } from "@/lib/frontend-route-access";
import NoAccess from "@/components/permissions/NoAccess";
import { useAuth } from "@/context/AuthContext";
import { allSlugsFor } from "@/config/appNav";
import SectionPage from "@/pages/SectionPage";
import ActivityPage from "@/pages/workspace/ActivityPage";
import AppRolesPage from "@/pages/workspace/AppRolesPage";
import { signInDestination } from '@/lib/sign-in-destination';

/**
 * Wraps a route element so it requires auth.
 * blockRoles: roles that should be bounced to /dashboard even if logged in.
 */
export function Protected({ children, blockRoles }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  const { pathname } = location;

  if (!ready)
    return (
      <div className="min-h-screen flex items-center justify-center bg-page">
        <div className="text-sm" style={{ color: "#6B7B7C" }}>
          Loading INOS…
        </div>
      </div>
    );

  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (blockRoles && blockRoles.includes(user.role))
    return <Navigate to="/dashboard" replace />;
  if (!canOpenFrontendRoute(user, pathname))
    return <NoAccess help="Contact your administrator if you need access to this page." />;

  return children;
}

/** Wraps a route element so it's only reachable when logged out (login/register/signup). */
export function PublicOnly({ children }) {
  const { user, ready } = useAuth();
  const { state } = useLocation();
  if (!ready) return null;
  if (user) return <Navigate to={signInDestination(state)} replace />;
  return children;
}

/** "/" -> /dashboard or /login depending on auth state. */
export function RootRedirect() {
  const { user, ready } = useAuth();
  if (!ready) return null;
  return <Navigate to={user ? "/dashboard" : "/login"} replace />;
}

/**
 * Any sidebar slug for `appKey` that isn't already covered by a hand-built
 * page gets a generic, functional SectionPage instead of ComingSoon.
 *
 * Returns plain { path, element } descriptors (not <Route> yet) so callers
 * can merge them with static children before generateRoutes turns
 * everything into JSX.
 */
export function sectionRoutes(appKey, realSlugs = []) {
  const set = new Set([...realSlugs, "edit-dashboard"]);
  return allSlugsFor(appKey)
    .filter((it) => it.slug && !it.slug.startsWith("/") && !set.has(it.slug))
    .map((it) => ({
      path: it.slug,
      // Common per-app menu items get real shared pages; everything else the generic SectionPage.
      element:
        it.slug === "activity" ? (
          <ActivityPage
            appKey={appKey === "adminConsole" ? undefined : appKey}
          />
        ) : it.slug === "roles" ? (
          <AppRolesPage appKey={appKey} />
        ) : (
          <SectionPage appKey={appKey} slugOverride={it.slug} />
        ),
    }));
}
