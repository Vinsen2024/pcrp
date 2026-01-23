import { TENANT_ALLOWED_ROLES } from "./roleConfig.js";

export async function listUsers({ deps, req }) {
  const tenantIdQuery = Number(req.query.tenantId);
  const isOps = req.user.role === "ADMIN" || req.user.role === "OPS";
  const tenantId = isOps ? (Number.isFinite(tenantIdQuery) ? tenantIdQuery : null) : req.user.tenantId;
  const where = {
    ...(tenantId ? { tenantId } : {}),
    ...(req.user.role === "TENANT_ADMIN" ? { role: { in: Array.from(TENANT_ALLOWED_ROLES) } } : {})
  };

  const users = await deps.userRepo.findMany({
    where,
    orderBy: { id: "asc" },
    select: {
      id: true,
      username: true,
      displayName: true,
      role: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
      tenantId: true,
    },
  });

  return { status: 200, body: { users } };
}
