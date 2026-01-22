import express from "express";
import { prisma } from "../../../infrastructure/persistence/prisma/prismaProvider.js";
import { asyncHandler } from "../../../server/src/utils/asyncHandler.js";
import { createPrismaRepos } from "../../../infrastructure/persistence/prisma/index.js";
import { listSignals } from "../../../application/use-cases/signals/listSignals.js";

const router = express.Router();

// GET /api/signals
// Query risk signals by ISBN (and optional recordId).
router.get("/", asyncHandler(async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await listSignals({ deps, req });
  return res.json(payload);
}));

export default router;
