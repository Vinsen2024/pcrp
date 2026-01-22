import express from "express";
import { prisma } from "../../../infrastructure/persistence/prisma/client.js";
import { createPrismaRepos } from "../../../infrastructure/persistence/prisma/index.js";
import { listSensitiveTerms } from "../../../application/use-cases/sensitiveTerms/listSensitiveTerms.js";
import { createSensitiveTerm } from "../../../application/use-cases/sensitiveTerms/createSensitiveTerm.js";
import { updateSensitiveTerm } from "../../../application/use-cases/sensitiveTerms/updateSensitiveTerm.js";
import { deleteSensitiveTerm } from "../../../application/use-cases/sensitiveTerms/deleteSensitiveTerm.js";
import { importSensitiveTerms } from "../../../application/use-cases/sensitiveTerms/importSensitiveTerms.js";

const router = express.Router();

router.get("/", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await listSensitiveTerms({ deps, req });
  return res.json(payload);
});

router.post("/", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await createSensitiveTerm({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
});

router.put("/:id", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await updateSensitiveTerm({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
});

router.delete("/:id", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await deleteSensitiveTerm({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
});

router.post("/import", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await importSensitiveTerms({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
});

export default router;
