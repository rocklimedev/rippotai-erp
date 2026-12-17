import { matchRoutes } from 'react-router-dom';

let routerRoutes = [];
let routePatterns = new Set();

export function setFrontendRouteCatalogue(routes) {
  routerRoutes = routes;
  routePatterns = new Set();

  function collect(entries, parent = '') {
    for (const route of entries) {
      const path = route.path?.startsWith('/')
        ? route.path
        : [parent, route.path].filter(Boolean).join('/');
      if (route.handle?.restrictable && path.startsWith('/') && path.length > 1 && path !== '/*')
        routePatterns.add(path.toLowerCase());
      if (route.children) collect(route.children, path);
    }
  }

  collect(routes);
}

export function getFrontendRoutePatterns() {
  return [...routePatterns].sort();
}

export function normalizeFrontendRouteRestrictions(value) {
  let restrictions = value;
  if (typeof restrictions === 'string') {
    try {
      restrictions = JSON.parse(restrictions);
    } catch {
      return [];
    }
  }
  return Array.isArray(restrictions)
    ? restrictions.filter((pattern) => typeof pattern === 'string' && pattern.startsWith('/'))
    : [];
}

export function groupFrontendRoutes(appCodes, appForPath, restrictions) {
  const apps = new Map(appCodes.map((code) => [code, []]));
  const miscellaneous = [];
  for (const path of [
    ...new Set([...routePatterns, ...normalizeFrontendRouteRestrictions(restrictions)]),
  ].sort()) {
    const paths = apps.get(appForPath(path)) ?? miscellaneous;
    paths.push(path);
  }
  return { apps, miscellaneous };
}

export function canOpenFrontendRoute(user, path) {
  const restrictions = normalizeFrontendRouteRestrictions(user?.frontend_route_restrictions);
  if (!restrictions.length) return true;
  const matches = matchRoutes(routerRoutes, path);
  const registeredPattern = matches?.reduce(
    (parent, { route }) =>
      route.path?.startsWith('/') ? route.path : [parent, route.path].filter(Boolean).join('/'),
    '',
  );
  if (registeredPattern && restrictions.includes(registeredPattern.toLowerCase())) return false;
  // Existing URL-specific and wildcard restrictions keep their pattern semantics.
  const legacy = restrictions
    .filter((pattern) => !routePatterns.has(pattern))
    .map((pattern) => ({ path: pattern }));
  const canonical = registeredPattern?.toLowerCase();
  if (canonical === '/projects/pipeline' && matchRoutes(legacy, '/crm/pipeline')) return false;
  if (canonical === '/approvals' && restrictions.includes('/settings/my-approvals')) return false;
  if (
    (canonical === '/projects/templates' || canonical === '/projects/file-manager') &&
    matchRoutes(legacy, '/command-center/file-manager')
  )
    return false;
  if (canonical === '/projects/file-manager' && matchRoutes(legacy, '/projects/project-files'))
    return false;
  return !matchRoutes(legacy, path);
}
