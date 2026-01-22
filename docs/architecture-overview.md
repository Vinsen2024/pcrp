# Architecture Overview

- Layers: entrypoints (HTTP/WS), application (use-cases), domain (rules).
- `server/` is a startup shell and compatibility layer.
- `services/audit-core/src/entrypoints` hosts inbound adapters.
- `services/audit-core/src/application` hosts business orchestration.
- `services/audit-core/src/domain` hosts pure algorithms.
- Deprecated: server/src/services, server/src/utils, server/src/shared.
- Routes should call use-cases rather than Prisma directly.
- Use-cases may temporarily accept Prisma during transition.
- Domain must avoid IO (DB/HTTP/MQ).
- Future infrastructure lives in `src/infrastructure` (phase B).
