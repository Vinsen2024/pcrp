import express from "express";
import bcrypt from "bcryptjs";
import { prisma } from "../services/prisma.js";
import { authMiddleware, signToken } from "../middleware/auth.js";

const router = express.Router();

/**
 * POST /api/auth/login
 * body: { username, password }
 * returns: { token, user }
 */
router.post("/login", async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ message: "username/password required" });
  }

  const user = await prisma.user.findUnique({
    where: { username },
    include: { tenant: true },
  });
  if (!user) return res.status(401).json({ message: "Invalid credentials" });
  if (user.isActive === false) return res.status(403).json({ message: "User disabled" });

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return res.status(401).json({ message: "Invalid credentials" });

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
});

// GET /api/auth/me
router.get("/me", authMiddleware, async (req, res) => {
  return res.json({ user: req.user });
});

// PATCH /api/auth/password
router.patch("/password", authMiddleware, async (req, res) => {
  const { oldPassword, newPassword } = req.body || {};
  if (!oldPassword || !newPassword) {
    return res.status(400).json({ message: "oldPassword/newPassword required" });
  }

  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user) return res.status(404).json({ message: "user not found" });
  const ok = await bcrypt.compare(oldPassword, user.passwordHash);
  if (!ok) return res.status(400).json({ message: "invalid password" });

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash },
  });
  return res.json({ ok: true });
});

export default router;
