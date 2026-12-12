# System architecture and local setup

| Repository area | Role |
| --- | --- |
| [rippotai-erp-frontend](../../rippotai-erp-frontend/package.json) | Main React and Vite ERP application, including staff and client experiences |
| [backend](../../backend/src/app.module.ts) | NestJS API, Sequelize models on MySQL, WebSocket integration and domain modules |
| [vendor-quote](../../vendor-quote/package.json) | Separate React and Vite vendor quotation application |
| [backend-v2](../../backend-v2/server.py) | Separate Python implementation with its own dependencies and tests |
| [docker-compose.yml](../../docker-compose.yml) | Deployment topology for NestJS, a separate export worker and Redis |

The main ERP calls the Nest API under `/api/v1`. Controllers expose module operations. Services implement domain rules and persist records through Sequelize. The deployment workflow builds the NestJS image from [backend/Dockerfile](../../backend/Dockerfile).

## Get a local environment running

1. Use Node 22 to match CI. Provision a development MySQL database and Redis for queue, caching or realtime features that depend on it.
2. Copy [backend/.env.example](../../backend/.env.example) to `backend/.env` and fill in development values. Configure `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASS` and `DB_NAME` for the local database. The [Sequelize config](../../backend/src/config/database.config.ts) disables automatic schema synchronization.
3. Load a team-approved baseline into the development database, then apply pending migrations for that baseline. The repository contains several snapshots with different schema and data histories. See [database rollout](../delivery/delivery-and-maintenance.md#database-rollout).
4. In `backend/`, run `npm ci` and `npm run start:dev`. In `rippotai-erp-frontend/`, run `npm ci` and `npm run dev`. The frontend defaults to the development API at `http://localhost:5000/api/v1`. Set `VITE_BACKEND_URL` when using another backend origin.
5. Sign in with a development staff account provisioned in the database. For export workflows, run `npm run start:export-worker` from `backend/` in a second terminal with the same development configuration.

For the vendor app, run `npm ci` and `npm run dev` in `vendor-quote/`. Confirm its [API config](../../vendor-quote/src/lib/config.js) separately and use a distinct Vite port if running both apps together. Check backend CORS for the chosen origin.

Sources worth opening first are [API bootstrap](../../backend/src/main.ts), [configuration and host resolution](../../rippotai-erp-frontend/src/lib/config.js) and [legacy architecture notes](ARCHITECTURE.md).
