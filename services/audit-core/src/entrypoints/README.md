# Entrypoints

This folder contains inbound adapters (HTTP/WS/consumers/cron) only.

## Guidelines
- Routes/controllers should **not** talk to Prisma directly.
- During the transition, some routes may still reference legacy server services; these should be removed in phase B.
- Entrypoints may call `src/application` use-cases and `src/domain` pure functions.
