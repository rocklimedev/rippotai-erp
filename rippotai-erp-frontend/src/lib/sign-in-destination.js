export function signInDestination(state) {
  const from = state?.from;
  if (typeof from?.pathname !== 'string' || !/^\/(?![/\\])/.test(from.pathname) ||
      from.pathname.includes('\\') || from.pathname === '/login') return '/dashboard';
  return { pathname: from.pathname, search: from.search, hash: from.hash };
}
