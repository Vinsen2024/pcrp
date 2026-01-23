import express from "express";
import { prisma } from "../../../server/src/services/prisma";
import { createPrismaRepos } from "../../../infrastructure/persistence/prisma/index.js";
import { authMiddleware } from "../middleware/auth.js";
import { asyncHandler } from "../../../server/src/utils/asyncHandler.js";
import { login } from "../../../application/use-cases/auth/login.js";
import { getMe } from "../../../application/use-cases/auth/getMe.js";
import { updatePassword } from "../../../application/use-cases/auth/updatePassword.js";

const router = express.Router();

/**
 * POST /api/auth/login
 * body: { username, password }
 * returns: { token, user }
 */
router.post("/login", asyncHandler(async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = createPrismaRepos(prisma);
  const result = await login({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
}));

// GET /api/auth/me
router.get("/me", authMiddleware, asyncHandler(async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = createPrismaRepos(prisma);
  const result = await getMe({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
}));

// PATCH /api/auth/password
router.patch("/password", authMiddleware, asyncHandler(async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = createPrismaRepos(prisma);
  const result = await updatePassword({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
}));

export default router;
