# RBAC and access architecture

The ERP makes several access decisions for the same request. A staff member can have permission to read project documents, be restricted from a particular project, have view-only access to a particular document type, and see financial values only if their role carries a further grant. Settings presents these controls together, while the application enforces them at the point where each decision matters.

| Decision | Where it is enforced |
| --- | --- |
| Is this an authenticated staff member? | JWT authentication and the portal access guard |
| Can the role perform this operation? | The API route’s `resource:action` requirement and the role’s grants |
| Should the application show this page or button? | App navigation, route restrictions and frontend permission checks |
| Can this user access this project or client? | Per-user project restrictions and request-scoped record filtering |
| Can the role access this document type or its financial values? | Document-type limits and the separate financial-values permission |
| What can an external client see? | The client portal’s share and session policy |

## From a staff session to an API decision

Nest registers its global HTTP guards in this order: throttling, JWT authentication, portal access, then permission checking. The portal guard keeps `USER` accounts out of staff routes. The permission guard checks the exact `@RequirePermission('resource:action')` declared by the route against the authenticated actor’s permissions. Admin roles go through the same grant check. An authenticated route without permission metadata is denied. Explicitly public routes and narrowly scoped account operations such as updating one’s own profile follow their own policies. [HTTP security module](../../backend/src/common/security/http-security.module.ts) · [Portal guard](../../backend/src/common/guards/portal-access.guard.ts) · [Permissions guard](../../backend/src/common/guards/permissions.guard.ts).

The authenticated request uses server-resolved role grants. The current implementation has a bounded, per-process role cache with a 30-second TTL. Its generation counter prevents a database read that started before invalidation from putting old grants back into the cache. [Role permission cache](../../backend/src/modules/rbac/role-permissions-cache.ts).

## How administrators configure access

The role matrix groups capabilities by app and by parts within an app, so administrators can work with familiar levels such as View, Edit and Create. The API still checks individual capabilities. The matrix can represent custom combinations, and an app may contain parts whose highest available action differs. App access is also configurable through role-to-app assignments. [Access catalogue](../../backend/src/modules/rbac/access-catalogue.ts) · [Access matrix service](../../backend/src/modules/rbac/access-matrix.service.ts).

Permission packages give roles a repeatable starting point. For example, the Site Engineer or Project Lead package adds a reviewed set of capabilities to the selected role. Applying it again is safe, and any grant can subsequently be adjusted individually. Package entries use stable IDs and explicit permission lists. [Permission package definitions](../../backend/src/modules/rbac/permission-packages.json) · [Package administration](permission-packages.md).

The frontend uses a registered catalogue of restrictable route patterns and user-specific route restrictions to control navigation and direct page entry. The `Can` component controls permission-aware UI. The Nest guards apply to the underlying API even when the request comes from outside the UI. [Frontend route matching](../../rippotai-erp-frontend/src/lib/frontend-route-access.js) · [Route access gate](../../rippotai-erp-frontend/src/components/permissions/RouteAccessGate.jsx) · [Can component](../../rippotai-erp-frontend/src/components/permissions/Can.jsx).

## How a project restriction follows a request

The project interceptor resolves denied projects for the current user and puts those IDs in a request-local `AsyncLocalStorage` context. On supported Sequelize models, hooks apply the exclusions to reads, counts and bulk mutations, and check the project ID on saves and bulk creates. The interceptor also checks project IDs on common request parameters and payloads. For raw SQL and work outside the HTTP request, trace how that path obtains and applies the scope because the ORM hooks depend on the request context. [Project access interceptor](../../backend/src/common/security/project-access.interceptor.ts) · [Project access helpers](../../backend/src/common/security/project-access.ts).

Two details matter in practice. An active Project Lead or Principal Architect assignment on a project takes precedence over a user restriction for that project. And when a client has both a restricted project and another active project outside the restriction, the client record can stay visible while the restricted project is excluded. [Project access interceptor](../../backend/src/common/security/project-access.interceptor.ts) · [Project restriction schema](../../backend/migrations/20261203_project_user_restrictions.sql) · [Grant overrides migration](../../backend/migrations/20261203_project_user_restrictions_grants.sql).

## Document access, financial values and external sharing

- **Document type.** A role can inherit the base document permissions or impose a limit of None, View, Edit or Create for a type. A View limit caps a role with broad document permissions at reading that type. A None limit also excludes the type where the document-list filter is applied. [Document-type policy](../../backend/src/common/security/document-type-access.ts) · [Document-type guard](../../backend/src/modules/documents/document-type-access.guard.ts).
- **Financial values.** `project-financial-values:read` is a separate grant. The response interceptor and participating export or PDF services use it to control what financial data is returned or rendered. A user may be allowed to open a project document while receiving its redacted form. [Financial access policy](../../backend/src/common/security/project-financial-values.ts) · [Response interceptor](../../backend/src/common/interceptors/strip-secrets.interceptor.ts).
- **External client access.** The client portal uses its own share and session flow. When publishing a document, follow the share through to the portal response and associated file download so delivery respects the client grant. [Client portal module](../../backend/src/modules/client-portal) · [Client document shares migration](../../backend/migrations/20261130_client_document_shares.sql) · [Client-link encryption](client-link-encryption.md).

## How to verify an access change

Use one staff member with the operation grant and another without it. For project documents, test an allowed and a restricted project, then apply a document-type limit to just one type. Check the list and count, direct record access, and the export or download when the feature supports one. For a financial document, compare its output with and without the financial-values grant. For a new or changed HTTP route, update its explicit classification and run the route catalogue check from `backend/` with `node scripts/catalogue-routes.cjs --check`. [Route classification CI](route-classification-ci.md) · [Staff route catalogue](../../backend/src/common/security/route-catalogue.json).
