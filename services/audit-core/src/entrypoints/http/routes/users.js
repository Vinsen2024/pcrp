import express from "express";
import bcrypt from "bcryptjs";
import { prisma } from "../../../server/src/services/prisma.js";
import { requireRoleAny } from "../middleware/auth.js";

const router = express.Router();

const TENANT_ALLOWED_ROLES = new Set([
  "TENANT_ADMIN",
  "TENANT_USER",
  "REVIEWER",
  "REVIEW_LEAD",
  "REVIEW_FINAL",
]);
const PLATFORM_ROLES = new Set(["ADMIN", "OPS"]);

function isTenantRole(role) {
  return TENANT_ALLOWED_ROLES.has(role);
}

router.use(requireRoleAny(["ADMIN", "OPS", "TENANT_ADMIN"]));

/**
 * List users (no passwordHash)
 */
router.get("/", async (req, res) => {
  const tenantIdQuery = Number(req.query.tenantId);
  const isOps = req.user.role === "ADMIN" || req.user.role === "OPS";
  const tenantId = isOps ? (Number.isFinite(tenantIdQuery) ? tenantIdQuery : null) : req.user.tenantId;
  const where = {
    ...(tenantId ? { tenantId } : {}),
    ...(req.user.role === "TENANT_ADMIN" ? { role: { in: Array.from(TENANT_ALLOWED_ROLES) } } : {})
  };

  const users = await prisma.user.findMany({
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
  res.json({ users });
});

/**
 * Create user
 * body: { username, password, role?, tenantId? }
 */
router.post("/", async (req, res) => {
  const { username, password, role, tenantId: bodyTenantId, displayName } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ message: "username/password required" });
  }
  const isTenantAdmin = req.user.role === "TENANT_ADMIN";
  const targetTenantId =
    isTenantAdmin ? req.user.tenantId : Number.isFinite(Number(bodyTenantId)) ? Number(bodyTenantId) : req.user.tenantId;
  const nextRole = role ? String(role) : "REVIEWER";

  const exists = await prisma.user.findUnique({ where: { username } });
  if (exists) {
    if (isTenantAdmin && exists.tenantId === targetTenantId && isTenantRole(nextRole) && !PLATFORM_ROLES.has(nextRole)) {
      if (exists.isActive === false) {
        const passwordHash = await bcrypt.hash(password, 10);
        const updated = await prisma.user.update({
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
        return res.status(200).json({ user: updated, message: "user reactivated" });
      }
    }
    return res.status(409).json({ message: "username already exists" });
  }

  if (isTenantAdmin) {
    if (!isTenantRole(nextRole)) {
      return res.status(400).json({ message: "role not allowed" });
    }
    if (PLATFORM_ROLES.has(nextRole)) {
      return res.status(400).json({ message: "role not allowed" });
    }
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const newUser = await prisma.user.create({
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
  return res.status(201).json({ user: newUser });
});

/**
 * Update user
 * PATCH /api/users/:id
 * body: { username?, password?, role?, isActive? }
 */
router.patch("/:id", async (req, res) => {
  const id = Number(req.params.id);
  const { username, password, role, isActive, displayName } = req.body || {};

  const before = await prisma.user.findUnique({ where: { id } });
  if (!before) return res.status(404).json({ message: "user not found" });

  if (req.user.role === "TENANT_ADMIN" && before.tenantId !== req.user.tenantId) {
    return res.status(403).json({ message: "Forbidden" });
  }

  const nextRole = role ? String(role) : before.role;
  if (req.user.role === "TENANT_ADMIN") {
    if (PLATFORM_ROLES.has(nextRole)) {
      return res.status(400).json({ message: "role not allowed" });
    }
    if (!isTenantRole(nextRole)) {
      return res.status(400).json({ message: "role not allowed" });
    }
  }

  const willDisable = typeof isActive === "boolean" && isActive === false;
  const willDemoteAdmin = before.role === "TENANT_ADMIN" && nextRole !== "TENANT_ADMIN";
  if (before.role === "TENANT_ADMIN" && (willDisable || willDemoteAdmin)) {
    const adminCount = await prisma.user.count({
      where: { tenantId: before.tenantId, role: "TENANT_ADMIN", isActive: true },
    });
    if (adminCount <= 1) {
      return res.status(400).json({ message: "at least one TENANT_ADMIN is required" });
    }
  }

  // if rename, check unique
  if (username && username !== before.username) {
    const exists = await prisma.user.findUnique({ where: { username } });
    if (exists) return res.status(409).json({ message: "username already exists" });
  }

  const data = {};
  if (typeof username === "string" && username.trim()) data.username = username.trim();
  if (typeof displayName === "string") data.displayName = displayName.trim() || null;
  if (typeof role === "string" && role) data.role = nextRole;
  if (typeof isActive === "boolean") data.isActive = isActive;
  if (typeof password === "string" && password.trim()) {
    data.passwordHash = await bcrypt.hash(password.trim(), 10);
  }

  const user = await prisma.user.update({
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

  return res.json({ user });
});

export default router;
