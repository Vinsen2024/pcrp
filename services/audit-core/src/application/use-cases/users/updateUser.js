import bcrypt from "bcryptjs";
import { isTenantRole, PLATFORM_ROLES } from "./roleConfig.js";

export async function updateUser({ deps, req }) {
  const id = Number(req.params.id);
  const { username, password, role, isActive, displayName } = req.body || {};

  const before = await deps.userRepo.findUnique({ where: { id } });
  if (!before) return { status: 404, body: { message: "user not found" } };

  if (req.user.role === "TENANT_ADMIN" && before.tenantId !== req.user.tenantId) {
    return { status: 403, body: { message: "Forbidden" } };
  }

  const nextRole = role ? String(role) : before.role;
  if (req.user.role === "TENANT_ADMIN") {
    if (PLATFORM_ROLES.has(nextRole)) {
      return { status: 400, body: { message: "role not allowed" } };
    }
    if (!isTenantRole(nextRole)) {
      return { status: 400, body: { message: "role not allowed" } };
    }
  }

  const willDisable = typeof isActive === "boolean" && isActive === false;
  const willDemoteAdmin = before.role === "TENANT_ADMIN" && nextRole !== "TENANT_ADMIN";
  if (before.role === "TENANT_ADMIN" && (willDisable || willDemoteAdmin)) {
    const adminCount = await deps.userRepo.count({
      where: { tenantId: before.tenantId, role: "TENANT_ADMIN", isActive: true },
    });
    if (adminCount <= 1) {
      return { status: 400, body: { message: "at least one TENANT_ADMIN is required" } };
    }
  }

  if (username && username !== before.username) {
    const exists = await deps.userRepo.findUnique({ where: { username } });
    if (exists) return { status: 409, body: { message: "username already exists" } };
  }

  const data = {};
  if (typeof username === "string" && username.trim()) data.username = username.trim();
  if (typeof displayName === "string") data.displayName = displayName.trim() || null;
  if (typeof role === "string" && role) data.role = nextRole;
  if (typeof isActive === "boolean") data.isActive = isActive;
  if (typeof password === "string" && password.trim()) {
    data.passwordHash = await bcrypt.hash(password.trim(), 10);
  }

  const user = await deps.userRepo.update({
    where: { id },
    data,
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

  return { status: 200, body: { user } };
}
