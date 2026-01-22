import express from "express";
import { prisma } from "../../../server/src/services/prisma.js";

const router = express.Router();

function getTenantId(req) {
  return String(req.user?.tenantCode || "");
}

function normalizeTerms(body) {
  if (Array.isArray(body?.terms)) {
    return body.terms.map((t) => String(t || "").trim()).filter(Boolean);
  }
  if (body?.term) {
    const t = String(body.term || "").trim();
    return t ? [t] : [];
  }
  return [];
}

router.get("/groups", async (req, res) => {
  const tenantId = getTenantId(req);
  const items = await prisma.userSensitiveGroup.findMany({
    where: { tenantId },
    orderBy: [{ updatedAt: "desc" }],
    include: { anchors: true, contexts: true, rule: true },
  });
  res.json({ items });
});

router.post("/groups", async (req, res) => {
  const tenantId = getTenantId(req);
  const { name, description, enabled } = req.body || {};
  if (!name) return res.status(400).json({ error: "name is required" });

  const group = await prisma.userSensitiveGroup.create({
    data: {
      tenantId,
      name: String(name).trim(),
      description: description ? String(description).trim() : null,
      enabled: enabled !== undefined ? Boolean(enabled) : true,
    },
  });

  res.json({ ok: true, item: group });
});

router.get("/groups/:id", async (req, res) => {
  const tenantId = getTenantId(req);
  const id = Number(req.params.id);
  const item = await prisma.userSensitiveGroup.findFirst({
    where: { id, tenantId },
    include: { anchors: true, contexts: true, rule: true },
  });
  if (!item) return res.status(404).json({ error: "group not found" });
  res.json({ item });
});

router.put("/groups/:id", async (req, res) => {
  const tenantId = getTenantId(req);
  const id = Number(req.params.id);
  const existing = await prisma.userSensitiveGroup.findFirst({ where: { id, tenantId } });
  if (!existing) return res.status(404).json({ error: "group not found" });

  const { name, description, enabled } = req.body || {};
  const updated = await prisma.userSensitiveGroup.update({
    where: { id },
    data: {
      name: name !== undefined ? String(name).trim() : existing.name,
      description: description !== undefined ? (description ? String(description).trim() : null) : existing.description,
      enabled: enabled !== undefined ? Boolean(enabled) : existing.enabled,
    },
  });

  res.json({ ok: true, item: updated });
});

router.delete("/groups/:id", async (req, res) => {
  const tenantId = getTenantId(req);
  const id = Number(req.params.id);
  const existing = await prisma.userSensitiveGroup.findFirst({ where: { id, tenantId } });
  if (!existing) return res.status(404).json({ error: "group not found" });

  await prisma.userSensitiveGroup.delete({ where: { id } });
  res.json({ ok: true });
});

router.post("/groups/:id/anchors", async (req, res) => {
  const tenantId = getTenantId(req);
  const groupId = Number(req.params.id);
  const group = await prisma.userSensitiveGroup.findFirst({ where: { id: groupId, tenantId } });
  if (!group) return res.status(404).json({ error: "group not found" });

  const terms = normalizeTerms(req.body);
  if (terms.length === 0) return res.status(400).json({ error: "term is required" });

  await prisma.userSensitiveAnchor.createMany({
    data: terms.map((term) => ({ groupId, term })),
  });

  const item = await prisma.userSensitiveGroup.findFirst({
    where: { id: groupId, tenantId },
    include: { anchors: true, contexts: true, rule: true },
  });
  res.json({ ok: true, item });
});

router.delete("/groups/:id/anchors/:anchorId", async (req, res) => {
  const tenantId = getTenantId(req);
  const groupId = Number(req.params.id);
  const anchorId = Number(req.params.anchorId);
  const anchor = await prisma.userSensitiveAnchor.findFirst({
    where: { id: anchorId, groupId, group: { tenantId } },
  });
  if (!anchor) return res.status(404).json({ error: "anchor not found" });

  await prisma.userSensitiveAnchor.delete({ where: { id: anchorId } });
  res.json({ ok: true });
});

router.post("/groups/:id/contexts", async (req, res) => {
  const tenantId = getTenantId(req);
  const groupId = Number(req.params.id);
  const group = await prisma.userSensitiveGroup.findFirst({ where: { id: groupId, tenantId } });
  if (!group) return res.status(404).json({ error: "group not found" });

  const terms = normalizeTerms(req.body);
  if (terms.length === 0) return res.status(400).json({ error: "term is required" });

  await prisma.userSensitiveContext.createMany({
    data: terms.map((term) => ({ groupId, term })),
  });

  const item = await prisma.userSensitiveGroup.findFirst({
    where: { id: groupId, tenantId },
    include: { anchors: true, contexts: true, rule: true },
  });
  res.json({ ok: true, item });
});

router.delete("/groups/:id/contexts/:contextId", async (req, res) => {
  const tenantId = getTenantId(req);
  const groupId = Number(req.params.id);
  const contextId = Number(req.params.contextId);
  const context = await prisma.userSensitiveContext.findFirst({
    where: { id: contextId, groupId, group: { tenantId } },
  });
  if (!context) return res.status(404).json({ error: "context not found" });

  await prisma.userSensitiveContext.delete({ where: { id: contextId } });
  res.json({ ok: true });
});

router.put("/groups/:id/rule", async (req, res) => {
  const tenantId = getTenantId(req);
  const groupId = Number(req.params.id);
  const group = await prisma.userSensitiveGroup.findFirst({ where: { id: groupId, tenantId } });
  if (!group) return res.status(404).json({ error: "group not found" });

  const { slop, enabled } = req.body || {};
  const data = {
    slop: Number.isFinite(Number(slop)) ? Number(slop) : 0,
    enabled: enabled !== undefined ? Boolean(enabled) : true,
  };

  const rule = await prisma.userSensitiveRule.upsert({
    where: { groupId },
    create: { groupId, ...data },
    update: data,
  });

  res.json({ ok: true, item: rule });
});

router.post("/compile-or-apply", async (_req, res) => {
  res.json({ ok: true, compiledAt: new Date().toISOString() });
});

export default router;
