import bcrypt from "bcryptjs";
import { isTenantRole, PLATFORM_ROLES } from "./roleConfig.js";

export async function createUser({ deps, req }) {
  const { username, password, role, tenantId: bodyTenantId, displayName } = req.body || {};
  if (!username || !password) {
    return { status: 400, body: { message: "username/password required" } };
  }
  const isTenantAdmin = req.user.role === "TENANT_ADMIN";
  const targetTenantId =
    isTenantAdmin ? req.user.tenantId : Number.isFinite(Number(bodyTenantId)) ? Number(bodyTenantId) : req.user.tenantId;
  const nextRole = role ? String(role) : "REVIEWER";

  const exists = await deps.userRepo.findUnique({ where: { username } });
  if (exists) {
    if (isTenantAdmin && exists.tenantId === targetTenantId && isTenantRole(nextRole) && !PLATFORM_ROLES.has(nextRole)) {
      if (exists.isActive === false) {
        const passwordHash = await bcrypt.hash(password, 10);
        const updated = await deps.userRepo.update({
          where: { id: exists.id },
          data: {
            displayName: displayName || null,
            passwordHash,
            role: nextRole,
            isActive: true,
          },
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
        return { status: 200, body: { user: updated, message: "user reactivated" } };
      }
    }
    return { status: 409, body: { message: "username already exists" } };
  }

  if (isTenantAdmin) {
    if (!isTenantRole(nextRole)) {
      return { status: 400, body: { message: "role not allowed" } };
    }
    if (PLATFORM_ROLES.has(nextRole)) {
      return { status: 400, body: { message: "role not allowed" } };
    }
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const newUser = await deps.userRepo.create({
    data: { username, displayName: displayName || null, passwordHash, role: nextRole, tenantId: targetTenantId },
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
  return { status: 201, body: { user: newUser } };
}
