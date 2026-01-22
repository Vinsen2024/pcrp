import express from "express";
import { prisma } from "../../../infrastructure/persistence/prisma/prismaProvider.js";
import { asyncHandler } from "../../../server/src/utils/asyncHandler.js";
import { createPrismaRepos } from "../../../infrastructure/persistence/prisma/index.js";
import { listDecisions } from "../../../application/use-cases/decisions/listDecisions.js";

const router = express.Router();

// GET /api/decisions
// Query canonical review decisions by ISBN.
router.get("/", asyncHandler(async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await listDecisions({ deps, req });
  return res.json(payload);
}));

export default router;
