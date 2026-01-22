# API Conventions

- Base prefix: `/api`.
- Health check: `/healthz`.
- JSON responses only.
- Success responses include data payloads (varies by endpoint).
- Errors return `{ error: "message" }` or `{ code, message }` as implemented.
- Pagination uses `page`, `pageSize`, `total`, and `items` where applicable.
- IDs in params are numeric unless noted.
- Authentication via Bearer JWT.
- Extensions mounted under `/api` with entitlement guards.
- Deprecated server/src services remain read-only during transition.
