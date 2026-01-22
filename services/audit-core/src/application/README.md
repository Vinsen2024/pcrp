# Application Layer

The application layer hosts use-cases that orchestrate business workflows.

## Guidelines
- Use-cases should focus on orchestration and input/output shaping.
- In phase A, use-cases may temporarily receive `prisma` directly to preserve existing behavior.
- In phase B, these will be refactored to depend on ports instead of concrete infrastructure.
