# Dev Quickstart

- Start point: `services/audit-core/server/src/index.js` is the entry script.
- Install dependencies at repo root (`npm install`).
- Run the audit-core server via node or existing scripts.
- Ensure environment variables for JWT and DB are configured.
- Web assets served from `services/audit-core/web/dist` if present.
- Health check available at `/healthz`.
- API routes under `/api`.
- WebSocket endpoint at `/ws`.
- Deprecated directories under server/src are read-only.
- New changes should target entrypoints/application/domain.
