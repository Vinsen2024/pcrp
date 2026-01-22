import express from "express";
import bcrypt from "bcryptjs";
import { prisma } from "../../../server/src/services/prisma.js";
import { authMiddleware, signToken } from "../middleware/auth.js";
import { asyncHandler } from "../../../server/src/utils/asyncHandler.js";

const router = express.Router();

/**
 * POST /api/auth/login
 * body: { username, password }
 * returns: { token, user }
 */
router.post("/login", asyncHandler(async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ code: 400, message: "username/password required" });
  }

  const user = await prisma.user.findUnique({
    where: { username },
    include: { tenant: true },
  });
  if (!user) return res.status(401).json({ code: 401, message: "Invalid credentials" });
  if (user.isActive === false) return res.status(403).json({ code: 403, message: "User disabled" });

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return res.status(401).json({ code: 401, message: "Invalid credentials" });

  const token = signToken(user);
  return res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      displayName: user.displayName || null,
      role: user.role,
      isActive: user.isActive,
      tenantId: user.tenantId,
      tenantCode: user.tenant?.code || null,
    },
  });
}));

// GET /api/auth/me
router.get("/me", authMiddleware, asyncHandler(async (req, res) => res.json({ user: req.user })));

// PATCH /api/auth/password
router.patch("/password", authMiddleware, asyncHandler(async (req, res) => {
  const { oldPassword, newPassword } = req.body || {};
  if (!oldPassword || !newPassword) {
    return res.status(400).json({ code: 400, message: "oldPassword/newPassword required" });
  }

  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user) return res.status(404).json({ code: 404, message: "user not found" });
  const ok = await bcrypt.compare(oldPassword, user.passwordHash);
  if (!ok) return res.status(400).json({ code: 400, message: "invalid password" });

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash },
  });
  return res.json({ ok: true });
}));

export default router;
