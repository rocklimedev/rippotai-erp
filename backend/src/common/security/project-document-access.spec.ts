import type { CurrentUserPayload } from '../interfaces/current-user-payload.interface';
import { canOpenProjectDocumentRoute, canReadProjectDocument } from './project-document-access';

const actor: CurrentUserPayload = {
  id: 'user',
  email: 'staff@example.test',
  name: 'Staff',
  roleId: 'role',
  roleName: 'STAFF',
  permissions: ['documents:read'],
};

describe('project document access', () => {
  const list = '/build/agreement';
  const record = '/projects/documents/42';

  it('allows a document through any available source route', () => {
    const user = { ...actor, frontend_route_restrictions: [list] };
    expect(canReadProjectDocument(user, 'documents', list, record)).toBe(true);
  });

  it('requires the document grant and at least one unrestricted source route', () => {
    expect(canReadProjectDocument(actor, 'drawings', list, record)).toBe(false);
    const user = { ...actor, frontend_route_restrictions: ['/build/*', '/projects/documents/:id'] };
    expect(canReadProjectDocument(user, 'documents', list, record)).toBe(false);
  });

  it('keeps a registered list available when only the record pattern is restricted', () => {
    const user = {
      ...actor,
      permissions: ['project-briefs:read'],
      frontend_route_restrictions: ['/crm/brief/:id'],
    };
    expect(canReadProjectDocument(user, 'project-briefs', '/crm/brief/all')).toBe(true);
    expect(canReadProjectDocument(user, 'project-briefs', '/crm/brief/42')).toBe(false);
  });

  it('keeps Templates available when only the project detail route is restricted', () => {
    const user = { ...actor, frontend_route_restrictions: ['/projects/:id'] };
    expect(canOpenProjectDocumentRoute(user, '/projects/templates')).toBe(true);
    expect(canOpenProjectDocumentRoute(user, '/projects/file-manager')).toBe(true);
    expect(canOpenProjectDocumentRoute(user, '/projects/42')).toBe(false);
    expect(canOpenProjectDocumentRoute({
      ...user,
      frontend_route_restrictions: ['/projects/templates'],
    }, '/projects/templates')).toBe(false);
  });
});
