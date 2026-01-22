import express from "express";
import { prisma } from "../../../infrastructure/persistence/prisma/client.js";
import { createPrismaRepos } from "../../../infrastructure/persistence/prisma/index.js";
import { listTenantTermGroups } from "../../../application/use-cases/termGroups/listTenantTermGroups.js";
import { createTenantTermGroup } from "../../../application/use-cases/termGroups/createTenantTermGroup.js";
import { getTenantTermGroup } from "../../../application/use-cases/termGroups/getTenantTermGroup.js";
import { updateTenantTermGroup } from "../../../application/use-cases/termGroups/updateTenantTermGroup.js";
import { deleteTenantTermGroup } from "../../../application/use-cases/termGroups/deleteTenantTermGroup.js";
import { updateTenantTermGroupMembers } from "../../../application/use-cases/termGroups/updateTenantTermGroupMembers.js";

const router = express.Router();

function sendOk(res, data) {
  return res.json({ ok: true, data });
}

function sendError(res, status, error) {
  return res.status(status).json({ ok: false, error });
}

router.get("/", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await listTenantTermGroups({ deps, req });
  if (payload?.error) return sendError(res, payload.status, payload.error);
  return sendOk(res, payload.data);
});

router.post("/", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await createTenantTermGroup({ deps, req });
  if (payload?.error) return sendError(res, payload.status, payload.error);
  return sendOk(res, payload.data);
});

router.get("/:id", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await getTenantTermGroup({ deps, req });
  if (payload?.error) return sendError(res, payload.status, payload.error);
  return sendOk(res, payload.data);
});

router.put("/:id", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await updateTenantTermGroup({ deps, req });
  if (payload?.error) return sendError(res, payload.status, payload.error);
  return sendOk(res, payload.data);
});

router.delete("/:id", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await deleteTenantTermGroup({ deps, req });
  if (payload?.error) return sendError(res, payload.status, payload.error);
  return sendOk(res, payload.data);
});

router.post("/:id/members", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await updateTenantTermGroupMembers({ deps, req });
  if (payload?.error) return sendError(res, payload.status, payload.error);
  return sendOk(res, payload.data);
});

export default router;
