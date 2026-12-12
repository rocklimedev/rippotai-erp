# Backend snapshot verification (12 December 2026)

Review owner: ERP backend maintainers
Scope: `backend.zip` supplied on 12 December 2026 (latest migration `20261210_client_collection_milestone.sql`)

This note records what was checked against the backend source in this snapshot and how the documentation was corrected. It supersedes the October 2026 baseline wherever the two differ. The October reviews remain as the historical baseline.

## Commands and results

| Check | Command | Result |
| --- | --- | --- |
| Install | `PUPPETEER_SKIP_DOWNLOAD=true npm ci` | Passed (936 packages) |
| Production build | `npm run build` | Passed |
| Type check, including specs | `npx tsc --noEmit -p tsconfig.json` | Fails with 8 errors in 5 spec files: `budget-guide.spec.ts` (3), `payment-milestone-paid.spec.ts` (2), `gate-engine.spec.ts` (1, arity 9 vs 8, unchanged since October), `payment-html.spec.ts` (1), `poa-html.spec.ts` (1). Production code compiles. |
| Unit tests | `npm test` | 128 of 130 suites pass; 1 skipped; 1 fails. Tests: 1,844 total, 1,838 passed in the run that included the frontend-dependent suite, 5 skipped. |
| Route classification | `node scripts/catalogue-routes.cjs --check` | Passed: 1,004 routes classified, 20 public, every other route carries a declared permission |
| Staff permission document | Regenerated with `scripts/catalogue-routes.cjs` | Identical to the archived `access/staff-api-permissions.md` |

The one failing suite, `config/dashboard-widgets.config.spec.ts`, reads `rippotai-erp-frontend/src/widgets/registry.jsx`, which is not in the backend archive. It fails for that reason only. The October review recorded a default test run that loaded 3 of 32 suites. In this snapshot the default run loads 130 of 130 suites, so that finding is resolved.

## October findings re-checked in code

| ID | October status | Status in this snapshot | Evidence |
| --- | --- | --- | --- |
| SEC-01 | Critical: 576 handlers unguarded | Addressed | Global guards registered in `http-security.module.ts`; catalogue check passes for all 1,004 routes |
| SEC-02 | Critical: open signup | Addressed | `AuthService.signup` always throws `ForbiddenException`; verification required before sign-in |
| SEC-03 | Critical: BOQ approval without actor | Addressed | `BoqService.approve` rejects a missing actor with 401; route guarded by `boq:approve` |
| SEC-04 | High: unauthenticated search reindex | Addressed | `SearchController` uses `JwtAuthGuard`; reindex restricted to administrators (per search security document) |
| SEC-05 | High: unguarded auth lifecycle endpoints | Addressed | `auth/tokens` controller uses `JwtAuthGuard`; generic token creation removed |
| SEC-06 | High: Zoho owner key taken from the URL | Open | `zoho/bigin/:ownerKey/...` routes still accept the owner key as a path parameter. They now carry `zoho-bigin:*` permissions, but the key is not bound to the caller's account. |
| SEC-07 | High: no rate limiting or headers | Addressed | `@nestjs/throttler`, Redis-backed storage, `helmet` used in `http-security.ts` |
| SEC-08 | Medium: public system endpoints | Addressed | Root, health readiness and system endpoints require `system:read` with `SystemAdminGuard` |
| SEC-09 | Medium: weak client-link key | Addressed | `client-link-crypto.ts` derives its key with HKDF from a dedicated secret; startup fails without it; no `inos` fallback |
| SEC-10 | Medium: OAuth tokens unencrypted | Partly addressed | Google and Microsoft tokens are encrypted through Vault transit (`oauth-token-crypto.service.ts`). Zoho token columns remain `TEXT` with no encryption (`zoho-token.model.ts`). |
| SEC-11 | Medium: public uploads | Addressed in configuration | Confidential downloads use HMAC-signed links valid for 300 seconds; `CDN_PRIVATE_PROXY_ENABLED` defaults to `false` in the example and must be enabled only after the CDN is configured |
| ARCH-01 | High: in-process jobs, no lock | Partly addressed | Reminder sync uses database leases (`lock_token`, `lock_until`). The automation engine still runs on `setInterval` with no lock. |
| ARCH-02 | High: event bus not durable | Open | No outbox table or code found in `src` or `migrations` |
| ARCH-03 | High: search index not maintained | Changed in form | Elasticsearch removed from the code; search reads the MySQL projection `erp_search_documents`, which is rebuilt by reindex |
| QA-01 | High: test harness loads few suites | Addressed | 130 suites load under `npm test` |

## Changes found in this snapshot that the documentation had not recorded

Email verification has a second delivery mode. Requests may specify `delivery: "code"`, which sends a 16-character code valid for 10 minutes. The default remains a link valid for 24 hours. Both paths are generic for unknown accounts.

Session renewal is implemented as `POST /api/v1/auth/renew` (permission `account:renew`). It renews when fewer than 15 minutes of a token's lifetime remain. The earlier documentation said 10 minutes.

The OAuth state signing secret is `OAUTH_STATE_SECRET`, required at startup and separate from the session secret, with a 10-minute lifetime.

The client portal no longer exposes the quotation comparison and selection routes that earlier documentation listed as public. It exposes `GET /public/client/:token/document/download`, which resolves the shared document through the link token.

The public route set is 20 routes. It now includes the Zoho email verification start and callback and the signed private-file route `GET /cdn/private/:key`.

The container image uses Node 22 on Alpine with Chromium. The October architecture PDF states Node 20 and is superseded on this point.

The backend enforces a 25 MiB upload limit. No 500 MB limit exists in the backend.

## Documents corrected by this snapshot

`access/session-security.md`, `access/authentication-query-cost.md`, `access/http-security.md`, `access/onboarding-policy.md`, `access/auth.md`, `platform/SETUP.md` and `documents/shared-document-data.md` were updated to match the code. The archive copies of `session-security.md` and `authentication-query-cost.md` were also copied into the backend's `docs/` folder, which previously held older versions.

## Open items carried forward

The Zoho owner key remains in the route path (SEC-06). Zoho tokens remain unencrypted (SEC-10). The event outbox is not implemented (ARCH-02). The automation timer has no distributed lock (ARCH-01). The type check fails in five spec files. `OAUTH_STATE_SECRET` is required but absent from `.env.example`. The frontend integration report, the frontend endpoint reconciliation and the frontend bundle size were not re-measured, because the frontend is not part of this snapshot.
