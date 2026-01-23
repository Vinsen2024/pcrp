# Architecture Notice (Server Layer)

The `services/audit-core/server` folder is now a startup shell and compatibility layer only.
Entry points have been moved under `services/audit-core/src/entrypoints`.

## Rules
- **Do not** add new business logic under `server/src`.
- New entrypoint code (HTTP/WS/cron/consumers) **must** live in `services/audit-core/src/entrypoints`.
- New business logic belongs in `services/audit-core/src/application` or `services/audit-core/src/domain`.
- Infrastructure implementations will live in `services/audit-core/src/infrastructure` in a future phase (B), once ports are introduced.

This notice is intended to freeze the legacy server tree and prevent new code from landing here.

## Legacy Dependency Guard (IMPORTANT)

The legacy `server/src/*` tree is frozen.

### ❌ Forbidden
Any code under the following directories MUST NOT import from:

- server/src/services/**
- server/src/utils/**
- server/src/shared/**

This applies to:
- entrypoints/
- application/
- domain/
- new infrastructure adapters

### ✅ Allowed (Temporary Legacy Bridges ONLY)

The following files are the ONLY allowed legacy bridges:

- infrastructure/metering/legacyMeteringBridge.js
- infrastructure/storage/legacyStorageBridge.js
- infrastructure/persistence/prisma/client.js

These bridges exist solely to isolate legacy dependencies and MUST NOT grow new logic.

### Enforcement

A repository guard (`scripts/guard-no-legacy-imports.sh`) is enforced in CI and local checks.
Any violation will fail the build.

