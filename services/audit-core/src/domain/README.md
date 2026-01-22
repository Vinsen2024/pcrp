# Domain Layer

The domain layer contains pure rules and algorithms.

## Guidelines
- No IO: **do not** access DB/HTTP/MQ/filesystem here.
- Keep functions pure and deterministic.
