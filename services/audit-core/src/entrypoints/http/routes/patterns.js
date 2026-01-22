import express from "express";
import { prisma } from "../../../infrastructure/persistence/prisma/client.js";
import { createPrismaRepos } from "../../../infrastructure/persistence/prisma/index.js";
import { listTenantPatterns } from "../../../application/use-cases/patterns/listTenantPatterns.js";
import { getTenantPatternSnapshot } from "../../../application/use-cases/patterns/getTenantPatternSnapshot.js";
import { createTenantPattern } from "../../../application/use-cases/patterns/createTenantPattern.js";
import { getTenantPattern } from "../../../application/use-cases/patterns/getTenantPattern.js";
import { updateTenantPattern } from "../../../application/use-cases/patterns/updateTenantPattern.js";
import { deleteTenantPattern } from "../../../application/use-cases/patterns/deleteTenantPattern.js";

const router = express.Router();

function sendOk(res, data) {
  return res.json({ ok: true, data });
}

function sendError(res, status, error) {
  return res.status(status).json({ ok: false, error });
}

router.get("/", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await listTenantPatterns({ deps, req });
  if (payload?.error) return sendError(res, payload.status, payload.error);
  return sendOk(res, payload.data);
});

router.get("/snapshot", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await getTenantPatternSnapshot({ deps, req });
  if (payload?.error) return sendError(res, payload.status, payload.error);
  return sendOk(res, payload.data);
});

router.post("/", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await createTenantPattern({ deps, req });
  if (payload?.error) return sendError(res, payload.status, payload.error);
  return sendOk(res, payload.data);
});

router.get("/:id", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await getTenantPattern({ deps, req });
  if (payload?.error) return sendError(res, payload.status, payload.error);
  return sendOk(res, payload.data);
});

router.put("/:id", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await updateTenantPattern({ deps, req });
  if (payload?.error) return sendError(res, payload.status, payload.error);
  return sendOk(res, payload.data);
});

router.delete("/:id", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await deleteTenantPattern({ deps, req });
  if (payload?.error) return sendError(res, payload.status, payload.error);
  return sendOk(res, payload.data);
});

export default router;
