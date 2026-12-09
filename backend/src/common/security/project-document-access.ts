import type { CurrentUserPayload } from '../interfaces/current-user-payload.interface';

export function canReadProjectDocument(
  actor: CurrentUserPayload,
  resource: string,
  ...paths: string[]
): boolean {
  return (
    actor.permissions.includes(`${resource}:read`) &&
    paths.some((path) => canOpenProjectDocumentRoute(actor, path))
  );
}

export function canOpenProjectDocumentRoute(
  actor: CurrentUserPayload,
  path: string,
): boolean {
  const parts = path.toLowerCase().split('/').filter(Boolean);
  return !(actor.frontend_route_restrictions ?? []).some((restriction) => {
    const pattern = restriction.toLowerCase().split('/').filter(Boolean);
    if (
      [
        '/projects/file-manager',
        '/projects/project-files',
        '/projects/templates',
      ].includes(path) &&
      pattern.length === 2 &&
      pattern[0] === 'projects' &&
      pattern[1].startsWith(':')
    )
      return false;
    // The router registers these static list routes separately from record routes.
    if (
      pattern.length === parts.length &&
      /^:(id|plannerid|scheduleid)$/.test(pattern.at(-1) ?? '') &&
      ['all', 'list'].includes(parts.at(-1) ?? '')
    )
      return false;
    return (
      pattern.every(
        (segment, index) =>
          segment === '*' ||
          (index < parts.length &&
            (segment.startsWith(':') || segment === parts[index])),
      ) &&
      (pattern.at(-1) === '*' || pattern.length === parts.length)
    );
  });
}

export function uploadedDocumentRoute(
  code: string | undefined,
  phase: string | null | undefined,
  drawing: boolean,
): string | undefined {
  if (code === 'PLAN_SIGNED_CONTRACT') return '/design/contract';
  if (code === 'PLAN_SIGNED_AGREEMENT') return '/build/agreement';
  if (code === 'DES_MATERIAL_PALETTE') return '/design/material-palette';
  if (code?.startsWith('PRE_') || phase === '03_PRE_DESIGN')
    return '/design/pre-design';
  if (drawing && phase === '06_TENDER') return '/design/tender-drawings';
  if (drawing && phase === '07_WORKING') return '/design/working-drawings';
  if (!drawing && phase === '05_DESIGN') return '/design/design';
}
