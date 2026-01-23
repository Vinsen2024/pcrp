import express from "express";
import { prisma } from "../../../server/src/services/prisma";
import { createPrismaRepos } from "../../../infrastructure/persistence/prisma/index.js";
import { requireRoleAny } from "../middleware/auth.js";
import { listUsers } from "../../../application/use-cases/users/listUsers.js";
import { createUser } from "../../../application/use-cases/users/createUser.js";
import { updateUser } from "../../../application/use-cases/users/updateUser.js";

const router = express.Router();

router.use(requireRoleAny(["ADMIN", "OPS", "TENANT_ADMIN"]));

/**
 * List users (no passwordHash)
 */
router.get("/", async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = createPrismaRepos(prisma);
  const result = await listUsers({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
});

/**
 * Create user
 * body: { username, password, role?, tenantId? }
 */
router.post("/", async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = createPrismaRepos(prisma);
  const result = await createUser({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
});

/**
 * Update user
 * PATCH /api/users/:id
 * body: { username?, password?, role?, isActive? }
 */
router.patch("/:id", async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = createPrismaRepos(prisma);
  const result = await updateUser({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
});

export default router;
