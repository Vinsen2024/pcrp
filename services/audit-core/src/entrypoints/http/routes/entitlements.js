import express from "express";
import { prisma } from "../../../server/src/services/prisma.js";

const router = express.Router();

const DEFAULT_FEATURES = [
  "AI",
  "VECTOR_FILTER",
  "PLATFORM_MASTER_DATA",
  "DASHBOARD",
  "MACHINE_REVIEW",
  "PLATFORM_MACHINE_REVIEW",
];

function mergeEntitlements(items) {
  const map = new Map(items.map((item) => [item.feature, item]));
  return DEFAULT_FEATURES.map((feature) => {
    const existing = map.get(feature);
    return existing || { feature, enabled: false, quota: 0, usedCount: 0 };
  });
}

router.get("/", async (req, res) => {
  const tenantId = req.user?.tenantId;
  if (!tenantId) {
    return res.status(400).json({ error: "tenant required" });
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

export default router;
