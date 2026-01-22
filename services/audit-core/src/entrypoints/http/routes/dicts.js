import express from "express";
import { prisma } from "../../../infrastructure/persistence/prisma/client.js";
import { createPrismaRepos } from "../../../infrastructure/persistence/prisma/index.js";
import { getDicts } from "../../../application/use-cases/dicts/getDicts.js";

const router = express.Router();

// GET /api/dicts?types=a,b,c
router.get("/", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await getDicts({ deps, req });
  return res.json(payload);
});

export default router;
