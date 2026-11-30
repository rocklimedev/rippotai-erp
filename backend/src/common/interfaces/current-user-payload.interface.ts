import type { DocumentTypeLimits } from '../security/document-type-access';

export interface CurrentUserPayload {
  id: string;
  email: string;
  name: string;
  roleId: string | null;
  roleName: string | null;
  permissions: string[];
  frontend_route_restrictions?: string[];
  document_type_access?: DocumentTypeLimits;
}
