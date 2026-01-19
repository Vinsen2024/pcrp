import express from "express";
import { prisma } from "../services/prisma.js";
import { requireRoleAny } from "../middleware/auth.js";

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

router.use(requireRoleAny(["ADMIN", "OPS"]));

router.get("/tenants", async (_req, res) => {
  const items = await prisma.tenant.findMany({
    orderBy: [{ id: "asc" }],
    select: {
      id: true,
      code: true,
      name: true,
      shortName: true,
      address: true,
      phone: true,
      contactName: true,
      contactEmail: true,
    },
  });
  res.json({ items });
});

router.post("/tenants", async (req, res) => {
  const { code, name, shortName, address, phone, contactName, contactEmail } = req.body || {};
  if (!code || !name) {
    return res.status(400).json({ error: "code and name are required" });
  }

  const tenant = await prisma.tenant.create({
    data: {
      code: String(code).trim(),
      name: String(name).trim(),
      shortName: shortName ? String(shortName).trim() : null,
      address: address ? String(address).trim() : null,
      phone: phone ? String(phone).trim() : null,
      contactName: contactName ? String(contactName).trim() : null,
      contactEmail: contactEmail ? String(contactEmail).trim() : null,
    },
  });

  await Promise.all(
    DEFAULT_FEATURES.map((feature) =>
      prisma.tenantEntitlement.upsert({
        where: { tenantId_feature: { tenantId: tenant.id, feature } },
        update: {},
        create: { tenantId: tenant.id, feature, enabled: false, quota: 0, usedCount: 0 },
      })
    )
  );

  res.status(201).json({ tenant });
});

router.get("/tenants/:tenantId", async (req, res) => {
  const tenantId = Number(req.params.tenantId);
  if (!tenantId) {
    return res.status(400).json({ error: "tenantId is required" });
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      id: true,
      code: true,
      name: true,
      shortName: true,
      address: true,
      phone: true,
      contactName: true,
      contactEmail: true,
    },
  });
  if (!tenant) {
    return res.status(404).json({ error: "tenant not found" });
  }

  res.json({ tenant });
});

router.patch("/tenants/:tenantId", async (req, res) => {
  const tenantId = Number(req.params.tenantId);
  if (!tenantId) {
    return res.status(400).json({ error: "tenantId is required" });
  }

  const { name, shortName, address, phone, contactName, contactEmail } = req.body || {};

  const tenant = await prisma.tenant.update({
    where: { id: tenantId },
    data: {
      name: typeof name === "string" ? name.trim() : undefined,
      shortName: typeof shortName === "string" ? shortName.trim() : undefined,
      address: typeof address === "string" ? address.trim() : undefined,
      phone: typeof phone === "string" ? phone.trim() : undefined,
      contactName: typeof contactName === "string" ? contactName.trim() : undefined,
      contactEmail: typeof contactEmail === "string" ? contactEmail.trim() : undefined,
    },
    select: {
      id: true,
      code: true,
      name: true,
      shortName: true,
      address: true,
      phone: true,
      contactName: true,
      contactEmail: true,
    },
  });

  res.json({ tenant });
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
