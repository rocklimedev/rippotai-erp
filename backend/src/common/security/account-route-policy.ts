import { ExecutionContext } from '@nestjs/common';

// Inherent account capabilities, not assignable staff grants. Target ownership
// remains mandatory in the controller/service (and in the profile guard).
export const ACCOUNT_ROUTES: Readonly<Record<string, string>> = Object.freeze({
  'AuthController.saveShortcutVisit': 'shortcuts:update-own',
  'AuthController.shortcuts': 'shortcuts:read',
  'AuthController.saveShortcuts': 'shortcuts:update-own',
  'AuthController.saveShortcutProject': 'shortcuts:update-own',
  'AuthController.me': 'account:read',
  'AuthController.renew': 'account:renew',
  'AuthController.logout': 'account:logout',
  'AuthController.changePassword': 'account:change-password',
  'AuthTokensController.findAllForUser': 'sessions:read-own',
  'AuthTokensController.revoke': 'sessions:revoke-own',
  'AuthTokensController.revokeAllForUser': 'sessions:revoke-own',
  'UsersController.updateProfile': 'profile:update-own',
  'UsersController.uploadAvatar': 'profile:update-own',
  'ClientPortalController.home': 'client-home:read-own',
  // The shared library also enforces route and document type access.
  'ProjectTemplatesController.list': 'templates:open',
  'ProjectTemplatesController.upload': 'templates:open',
  'ProjectTemplatesController.download': 'templates:open',
  'ProjectFilesController.projects': 'templates:open',
  'ProjectFilesController.list': 'templates:open',
  'ProjectFilesController.download': 'templates:open',
  // The job service additionally enforces ownership and the original grant.
  'ExportJobsController.status': 'exports:read-own',
  'ExportJobsController.result': 'exports:read-own',
  'ExportJobsController.retry': 'exports:retry-own',
});

export function accountCapability(
  context: ExecutionContext,
): string | undefined {
  return ACCOUNT_ROUTES[
    `${context.getClass().name}.${context.getHandler().name}`
  ];
}

export function isAccountRoute(
  context: ExecutionContext,
  permission?: string,
): boolean {
  const capability = accountCapability(context);
  return !!capability && capability === permission;
}
