import express from "express";
import bcrypt from "bcryptjs";
import { prisma } from "../services/prisma.js";
import { requireRole } from "../middleware/auth.js";

const router = express.Router();

/**
 * Admin-only: list users (no passwordHash)
 */
router.get("/", requireRole("ADMIN"), async (_req, res) => {
  const users = await prisma.user.findMany({
    orderBy: { id: "asc" },
    select: { id: true, username: true, role: true, isActive: true, createdAt: true, updatedAt: true },
  });
  res.json({ users });
});

/**
 * Admin-only: create user
 * body: { username, password, role? }
 */
router.post("/", requireRole("ADMIN"), async (req, res) => {
  const { username, password, role } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ message: "username/password required" });
  }
  const exists = await prisma.user.findUnique({ where: { username } });
  if (exists) return res.status(409).json({ message: "username already exists" });

  const passwordHash = await bcrypt.hash(password, 10);
  const newUser = await prisma.user.create({
    data: { username, passwordHash, role: role || "REVIEWER", tenantId: req.user.tenantId },
    select: { id: true, username: true, role: true, isActive: true, createdAt: true, updatedAt: true },
  });
  return res.status(201).json({ user: newUser });
});

/**
 * Admin-only: update user
 * PATCH /api/users/:id
 * body: { username?, password?, role?, isActive? }
 */
router.patch("/:id", requireRole("ADMIN"), async (req, res) => {
  const id = Number(req.params.id);
  const { username, password, role, isActive } = req.body || {};

  const before = await prisma.user.findUnique({ where: { id } });
  if (!before) return res.status(404).json({ message: "user not found" });

  // if rename, check unique
  if (username && username !== before.username) {
    const exists = await prisma.user.findUnique({ where: { username } });
    if (exists) return res.status(409).json({ message: "username already exists" });
  }

  const data = {};
  if (typeof username === "string" && username.trim()) data.username = username.trim();
  if (typeof role === "string" && role) data.role = role;
  if (typeof isActive === "boolean") data.isActive = isActive;
  if (typeof password === "string" && password.trim()) {
    data.passwordHash = await bcrypt.hash(password.trim(), 10);
  }

  const user = await prisma.user.update({
    where: { id },
    data,
    select: { id: true, username: true, role: true, isActive: true, createdAt: true, updatedAt: true },
  });

  return res.json({ user });
});

export default router;
