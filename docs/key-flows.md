# Key Flows

- Task listing: entrypoints route -> application use-case -> Prisma.
- Task detail: entrypoints route -> application use-case -> Prisma.
- Attachment upload: public upload route -> storage -> attachment record.
- Machine review run: entrypoint -> use-case -> findings + signals.
- Machine review config: entrypoint -> use-case -> config persistence.
- Sensitive terms management: entrypoint -> Prisma.
- Patterns matching: entrypoint -> pattern services -> findings.
- Entitlements: entrypoint -> entitlement checks -> downstream actions.
- Audit logging: use-cases write audit log records.
- Deprecated server/src services are transitional only.
