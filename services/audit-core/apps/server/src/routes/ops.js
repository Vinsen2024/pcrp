import express from "express";
import { prisma } from "../services/prisma.js";
import { requireRole } from "../middleware/auth.js";

const router = express.Router();

const DEFAULT_FEATURES = [
  "AI",
  "VECTOR_FILTER",
  "PLATFORM_MASTER_DATA",
  "DASHBOARD",
  "MACHINE_REVIEW",
];

function mergeEntitlements(items) {
  const map = new Map(items.map((item) => [item.feature, item]));
  return DEFAULT_FEATURES.map((feature) => {
    const existing = map.get(feature);
    return existing || { feature, enabled: false, quota: 0, usedCount: 0 };
  });
}

router.use(requireRole("ADMIN"));

router.get("/tenants", async (_req, res) => {
  const items = await prisma.tenant.findMany({
    orderBy: [{ id: "asc" }],
    select: { id: true, code: true, name: true },
  });
  res.json({ items });
});

router.get("/tenants/:tenantId/entitlements", async (req, res) => {
  const tenantId = Number(req.params.tenantId);
  if (!tenantId) {
    return res.status(400).json({ error: "tenantId is required" });
  }

  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) {
    return res.status(404).json({ error: "tenant not found" });
  }

  const entitlements = await prisma.tenantEntitlement.findMany({
    where: { tenantId },
    select: { feature: true, enabled: true, quota: true, usedCount: true },
    orderBy: [{ feature: "asc" }],
  });

  res.json({
    tenant: { id: tenant.id, code: tenant.code, name: tenant.name },
    entitlements: mergeEntitlements(entitlements),
  });
});

router.put("/tenants/:tenantId/entitlements/:feature", async (req, res) => {
  const tenantId = Number(req.params.tenantId);
  const feature = String(req.params.feature || "").toUpperCase();
  if (!tenantId || !feature) {
    return res.status(400).json({ error: "tenantId and feature are required" });
  }

  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) {
    return res.status(404).json({ error: "tenant not found" });
  }

  const { enabled, quota } = req.body || {};
  const data = {
    enabled: typeof enabled === "boolean" ? enabled : false,
    quota: Number.isFinite(Number(quota)) ? Math.max(0, Number(quota)) : 0,
  };

  const entitlement = await prisma.tenantEntitlement.upsert({
    where: { tenantId_feature: { tenantId, feature } },
    create: { tenantId, feature, ...data },
    update: data,
    select: { feature: true, enabled: true, quota: true, usedCount: true },
  });

  res.json({ ok: true, entitlement });
});

export default router;
