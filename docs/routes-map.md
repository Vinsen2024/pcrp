# Routes Map (audit-core vs extensions)

> 说明：extensions 路由由 `services/audit-core/apps/server/src/extensions/index.js` 聚合挂载，
> 并通过 `EXTENSIONS_ENABLED`（逗号分隔，如 `AI,PLATFORM_MASTER_DATA,DASHBOARD`）进行功能开关。
> 未设置 `EXTENSIONS_ENABLED` 时默认全部启用。
> `VECTOR_FILTER_MODE=local|http`，HTTP 模式需配置 `VECTOR_FILTER_URL`。

| Route path | Handler file | Ownership |
| --- | --- | --- |
| `/healthz` | `services/audit-core/apps/server/src/index.js` | audit-core |
| `/api/auth` | `services/audit-core/apps/server/src/routes/auth.js` | audit-core |
| `/api/upload-sessions` (public) | `services/audit-core/apps/server/src/routes/uploadSessionsPublic.js` | audit-core |
| `/api/users` | `services/audit-core/apps/server/src/routes/users.js` | audit-core |
| `/api/dicts` | `services/audit-core/apps/server/src/routes/dicts.js` | audit-core |
| `/api/tasks` | `services/audit-core/apps/server/src/routes/tasks.js` | audit-core |
| `/api/records` | `services/audit-core/apps/server/src/routes/records.js` | audit-core |
| `/api/decisions` | `services/audit-core/apps/server/src/routes/decisions.js` | audit-core |
| `/api/signals` | `services/audit-core/apps/server/src/routes/signals.js` | audit-core |
| `/api/books` | `services/audit-core/apps/server/src/routes/books.js` | audit-core |
| `/api/physical` | `services/audit-core/apps/server/src/routes/physical.js` | audit-core |
| `/api/upload-sessions` (protected) | `services/audit-core/apps/server/src/routes/uploadSessions.js` | audit-core |
| `/api/files` | `services/audit-core/apps/server/src/routes/files.js` | audit-core |
| `/api/import` | `services/audit-core/apps/server/src/routes/imports.js` | audit-core |
| `/api/sensitive-terms` | `services/audit-core/apps/server/src/routes/sensitiveTerms.js` | audit-core |
| `/api/machine-review` | `services/audit-core/apps/server/src/routes/machineReview.js` | audit-core |
| `/api/ai` | `services/extensions/ai/router.js` | extensions |
| `/api/platform-books` | `services/extensions/platform-master-data/router.js` | extensions |
| `/api/dashboard` | `services/extensions/dashboard/router.js` | extensions |
| `/api/vector-filter` | `services/extensions/vector-filter/router.js` | extensions |
