# Architecture Notice (Server Layer)

The `services/audit-core/server` folder is now a startup shell and compatibility layer only.
Entry points have been moved under `services/audit-core/src/entrypoints`.

## Rules
- **Do not** add new business logic under `server/src`.
- New entrypoint code (HTTP/WS/cron/consumers) **must** live in `services/audit-core/src/entrypoints`.
- New business logic belongs in `services/audit-core/src/application` or `services/audit-core/src/domain`.
- Infrastructure implementations will live in `services/audit-core/src/infrastructure` in a future phase (B), once ports are introduced.

This notice is intended to freeze the legacy server tree and prevent new code from landing here.
