import express from "express";
import { prisma } from "../../../infrastructure/persistence/prisma/client.js";
import { createPrismaRepos } from "../../../infrastructure/persistence/prisma/index.js";
import { listTenantTerms } from "../../../application/use-cases/terms/listTenantTerms.js";
import { createTenantTerm } from "../../../application/use-cases/terms/createTenantTerm.js";

const router = express.Router();

function sendOk(res, data) {
  return res.json({ ok: true, data });
}

function sendError(res, status, error) {
  return res.status(status).json({ ok: false, error });
}

router.get("/", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await listTenantTerms({ deps, req });
  if (payload?.error) return sendError(res, payload.status, payload.error);
  return sendOk(res, payload.data);
});

router.post("/", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await createTenantTerm({ deps, req });
  if (payload?.error) return sendError(res, payload.status, payload.error);
  return sendOk(res, payload.data);
});

export default router;
