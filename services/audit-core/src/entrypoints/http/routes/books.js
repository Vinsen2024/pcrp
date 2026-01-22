import express from "express";
import { prisma } from "../../../infrastructure/persistence/prisma/prismaProvider.js";
import { createPrismaRepos } from "../../../infrastructure/persistence/prisma/index.js";
import { getPermanentPassBooks } from "../../../application/use-cases/books/getPermanentPassBooks.js";

const router = express.Router();

// GET /api/books/permanent-pass
// Returns books whose latest (most recent) review decision is PASS with PERMANENT passType.job
router.get("/permanent-pass", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await getPermanentPassBooks({ deps, req });
  return res.json(payload);
});

export default router;
