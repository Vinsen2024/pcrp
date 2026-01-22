import express from "express";
import { prisma } from "../../../server/src/services/prisma.js";
import { requireRole } from "../middleware/auth.js";

const router = express.Router();

async function resolveActiveVersion({ tenantCode }) {
  const assignment = tenantCode
    ? await prisma.platformSensitiveAssignment.findFirst({
        where: { tenantId: tenantCode },
        include: { publish: true },
      })
    : null;
  const publish = assignment?.publish
    || await prisma.platformSensitivePublish.findFirst({ where: { active: true } });
  if (!publish) return null;

  return {
    publishId: publish.id,
    version: publish.version,
    ruleVersion: `platform-${publish.version}`,
    publishedAt: publish.publishedAt ?? publish.createdAt,
    distributedAt: assignment?.createdAt ?? null,
  };
}

router.get("/active-version", async (req, res) => {
  const tenantCode = String(req.user?.tenantCode || "");
  const activeVersion = await resolveActiveVersion({ tenantCode });
  res.json({ activeVersion });
});

router.use(requireRole("ADMIN"));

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

router.get("/groups", async (_req, res) => {
  const items = await prisma.platformSensitiveGroup.findMany({
    orderBy: [{ updatedAt: "desc" }],
    include: { anchors: true, contexts: true, rule: true },
  });
  res.json({ items });
});

router.post("/groups", async (req, res) => {
  const { name, description, enabled } = req.body || {};
  if (!name) return res.status(400).json({ error: "name is required" });

  const group = await prisma.platformSensitiveGroup.create({
    data: {
      name: String(name).trim(),
      description: description ? String(description).trim() : null,
      enabled: enabled !== undefined ? Boolean(enabled) : true,
    },
  });

  res.json({ ok: true, item: group });
});

router.get("/groups/:id", async (req, res) => {
  const id = Number(req.params.id);
  const item = await prisma.platformSensitiveGroup.findFirst({
    where: { id },
    include: { anchors: true, contexts: true, rule: true },
  });
  if (!item) return res.status(404).json({ error: "group not found" });
  res.json({ item });
});

router.put("/groups/:id", async (req, res) => {
  const id = Number(req.params.id);
  const existing = await prisma.platformSensitiveGroup.findFirst({ where: { id } });
  if (!existing) return res.status(404).json({ error: "group not found" });

  const { name, description, enabled } = req.body || {};
  const updated = await prisma.platformSensitiveGroup.update({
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
  const id = Number(req.params.id);
  const existing = await prisma.platformSensitiveGroup.findFirst({ where: { id } });
  if (!existing) return res.status(404).json({ error: "group not found" });

  await prisma.platformSensitiveGroup.delete({ where: { id } });
  res.json({ ok: true });
});

router.post("/groups/:id/anchors", async (req, res) => {
  const groupId = Number(req.params.id);
  const group = await prisma.platformSensitiveGroup.findFirst({ where: { id: groupId } });
  if (!group) return res.status(404).json({ error: "group not found" });

  const terms = normalizeTerms(req.body);
  if (terms.length === 0) return res.status(400).json({ error: "term is required" });

  await prisma.platformSensitiveAnchor.createMany({
    data: terms.map((term) => ({ groupId, term })),
  });

  const item = await prisma.platformSensitiveGroup.findFirst({
    where: { id: groupId },
    include: { anchors: true, contexts: true, rule: true },
  });
  res.json({ ok: true, item });
});

router.delete("/groups/:id/anchors/:anchorId", async (req, res) => {
  const groupId = Number(req.params.id);
  const anchorId = Number(req.params.anchorId);
  const anchor = await prisma.platformSensitiveAnchor.findFirst({
    where: { id: anchorId, groupId },
  });
  if (!anchor) return res.status(404).json({ error: "anchor not found" });

  await prisma.platformSensitiveAnchor.delete({ where: { id: anchorId } });
  res.json({ ok: true });
});

router.post("/groups/:id/contexts", async (req, res) => {
  const groupId = Number(req.params.id);
  const group = await prisma.platformSensitiveGroup.findFirst({ where: { id: groupId } });
  if (!group) return res.status(404).json({ error: "group not found" });

  const terms = normalizeTerms(req.body);
  if (terms.length === 0) return res.status(400).json({ error: "term is required" });

  await prisma.platformSensitiveContext.createMany({
    data: terms.map((term) => ({ groupId, term })),
  });

  const item = await prisma.platformSensitiveGroup.findFirst({
    where: { id: groupId },
    include: { anchors: true, contexts: true, rule: true },
  });
  res.json({ ok: true, item });
});

router.delete("/groups/:id/contexts/:contextId", async (req, res) => {
  const groupId = Number(req.params.id);
  const contextId = Number(req.params.contextId);
  const context = await prisma.platformSensitiveContext.findFirst({
    where: { id: contextId, groupId },
  });
  if (!context) return res.status(404).json({ error: "context not found" });

  await prisma.platformSensitiveContext.delete({ where: { id: contextId } });
  res.json({ ok: true });
});

router.put("/groups/:id/rule", async (req, res) => {
  const groupId = Number(req.params.id);
  const group = await prisma.platformSensitiveGroup.findFirst({ where: { id: groupId } });
  if (!group) return res.status(404).json({ error: "group not found" });

  const { slop, enabled } = req.body || {};
  const data = {
    slop: Number.isFinite(Number(slop)) ? Number(slop) : 0,
    enabled: enabled !== undefined ? Boolean(enabled) : true,
  };

  const rule = await prisma.platformSensitiveRule.upsert({
    where: { groupId },
    create: { groupId, ...data },
    update: data,
  });

  res.json({ ok: true, item: rule });
});

router.get("/publishes", async (_req, res) => {
  const items = await prisma.platformSensitivePublish.findMany({
    orderBy: [{ createdAt: "desc" }],
  });
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [publishCount, distributeCount, lastAssignment] = await Promise.all([
    prisma.platformSensitivePublish.count({ where: { createdAt: { gte: since } } }),
    prisma.platformSensitiveAssignment.count({ where: { createdAt: { gte: since } } }),
    prisma.platformSensitiveAssignment.findFirst({ orderBy: [{ createdAt: "desc" }] }),
  ]);
  const lastPublish = items[0] || null;
  res.json({
    items,
    stats: {
      last7DaysPublishCount: publishCount,
      last7DaysDistributeCount: distributeCount,
      lastPublish: {
        status: lastPublish ? "SUCCESS" : "FAILED",
        at: lastPublish?.publishedAt ?? lastPublish?.createdAt ?? null,
      },
      lastDistribute: {
        status: lastAssignment ? "SUCCESS" : "FAILED",
        at: lastAssignment?.createdAt ?? null,
      },
    },
  });
});

router.get("/records", async (req, res) => {
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const [publishes, assignments] = await Promise.all([
    prisma.platformSensitivePublish.findMany({
      orderBy: [{ createdAt: "desc" }],
      take: limit,
    }),
    prisma.platformSensitiveAssignment.findMany({
      orderBy: [{ createdAt: "desc" }],
      take: limit,
      include: { publish: true },
    }),
  ]);

  const records = [
    ...publishes.map((item) => ({
      id: `publish-${item.id}`,
      type: "PUBLISH",
      status: item ? "SUCCESS" : "FAILED",
      version: item.version,
      note: item.note,
      tenantId: null,
      operator: null,
      createdAt: item.createdAt,
      occurredAt: item.publishedAt ?? item.createdAt,
    })),
    ...assignments.map((item) => ({
      id: `distribute-${item.id}`,
      type: "DISTRIBUTE",
      status: item ? "SUCCESS" : "FAILED",
      version: item.publish?.version ?? null,
      note: null,
      tenantId: item.tenantId,
      operator: null,
      createdAt: item.createdAt,
      occurredAt: item.createdAt,
    })),
  ]
    .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())
    .slice(0, limit);

  res.json({ items: records });
});

router.post("/publish", async (req, res) => {
  const { version, note } = req.body || {};
  const finalVersion = version ? String(version).trim() : `v${Date.now()}`;

  await prisma.platformSensitivePublish.updateMany({
    where: { active: true },
    data: { active: false },
  });

  const item = await prisma.platformSensitivePublish.create({
    data: {
      version: finalVersion,
      note: note ? String(note).trim() : null,
      active: true,
      publishedAt: new Date(),
    },
  });

  res.json({ ok: true, item });
});

router.post("/distribute", async (req, res) => {
  const { tenantId, publishId, version } = req.body || {};
  if (!tenantId) return res.status(400).json({ error: "tenantId is required" });

  let publish = null;
  if (publishId) {
    publish = await prisma.platformSensitivePublish.findUnique({ where: { id: Number(publishId) } });
  } else if (version) {
    publish = await prisma.platformSensitivePublish.findUnique({ where: { version: String(version).trim() } });
  } else {
    publish = await prisma.platformSensitivePublish.findFirst({ where: { active: true } });
  }

  if (!publish) return res.status(404).json({ error: "publish not found" });

  const assignment = await prisma.platformSensitiveAssignment.upsert({
    where: {
      tenantId: String(tenantId),
    },
    create: { tenantId: String(tenantId), publishId: publish.id },
    update: { publishId: publish.id },
  });

  res.json({ ok: true, item: assignment, publish });
});

export default router;
