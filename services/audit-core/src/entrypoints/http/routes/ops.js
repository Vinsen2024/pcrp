import express from "express";
import { prisma } from "../../../server/src/services/prisma";
import { createPrismaRepos } from "../../../infrastructure/persistence/prisma/index.js";
import { requireRoleAny } from "../middleware/auth.js";
import { listExtensions } from "../../../application/use-cases/ops/listExtensions.js";
import {
  createTenant,
  getTenant,
  listTenantEntitlements,
  listTenants,
  updateTenant,
  updateTenantEntitlement,
} from "../../../application/use-cases/ops/tenants.js";

const router = express.Router();

router.use(requireRoleAny(["ADMIN", "OPS"]));

router.get("/extensions", async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = createPrismaRepos(prisma);
  const result = await listExtensions({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
});

router.get("/tenants", async (_req, res) => {
  const request = { body: {}, params: {}, query: {}, user: null };
  const deps = createPrismaRepos(prisma);
  const result = await listTenants({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
});

router.post("/tenants", async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = createPrismaRepos(prisma);
  const result = await createTenant({ deps, req: request });
  if (result.status !== 201) return res.status(result.status).json(result.body);
  return res.status(201).json(result.body);
});

router.get("/tenants/:tenantId", async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = createPrismaRepos(prisma);
  const result = await getTenant({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
});

router.patch("/tenants/:tenantId", async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = createPrismaRepos(prisma);
  const result = await updateTenant({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
});

router.get("/tenants/:tenantId/entitlements", async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = createPrismaRepos(prisma);
  const result = await listTenantEntitlements({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
});

router.put("/tenants/:tenantId/entitlements/:feature", async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = createPrismaRepos(prisma);
  const result = await updateTenantEntitlement({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
});

export default router;
