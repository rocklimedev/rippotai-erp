# Delivery and maintenance

## How a change moves through the repository

1. Find the user action in [frontend routes](../../rippotai-erp-frontend/src/router/routes) or the owning workspace. Trace its API call to the controller and service.
2. Reuse the domain model and the existing permission and file boundaries. When a change adds stored data, pair the code with a dated SQL migration and cover existing records.
3. Exercise the workflow from the normal user entry point. Follow updates into related lists, search, metrics, approvals or exports when they consume the same record.
4. Check the relevant existing tests and record any external verification that needs a configured environment. Update this guide and link to the deeper runbook or migration.

## Database rollout

The API has Sequelize synchronization disabled. Inspect the target schema and migration history, back up the target, and review the pending [SQL migrations](../../backend/migrations) against that state. Some snapshots already include later changes. Some migrations remove data, including the November 10 quotation and shortlist cleanup. Inspect destructive statements before applying those migrations. The deployment workflow shown in this repository updates containers and performs no explicit SQL migration step.

## Checks available in this repository

| Change | Checks |
| --- | --- |
| Backend domain or contract | `npm run build`, focused `npm test -- <spec>`, relevant `npm run test:e2e` with a configured test environment |
| New or changed backend routes | [Route classification CI](../access/route-classification-ci.md), [route security workflow](../../.github/workflows/backend-route-security.yml) |
| ERP frontend | `npm run build`, `npm run lint:hooks`, and `npm run test:session` where request or session behavior changes |
| File and export workflows | Representative upload, preview, download and export jobs with the applicable permissions and storage configuration |

## Deployment

The [backend deploy workflow](../../.github/workflows/rippotai-erp-backend-deploy.yml) runs for qualifying pushes to `main`. It runs route security classification, builds the image and pushes to GHCR. The remote Compose step pulls and recreates the backend and export worker, then tests and reloads Nginx. The root [Compose file](../../docker-compose.yml) runs Redis with a persistent volume and expects the deployment environment file. The frontend projects carry their own Vercel configuration. Review the [deployment reference](DEPLOYMENT.md) for environment and proxy responsibilities.

After deploying, verify the API and worker are running, then exercise a signed-in read, a representative mutation and an export or private file download if those paths changed.
