import express from "express";
import { computePatternsSnapshot } from "../../../server/src/services/machineReviewPatterns.js";
import { prisma } from "../../../server/src/services/prisma.js";

const router = express.Router();

function getTenantId(req) {
  return req.user?.tenantId;
}

function sendOk(res, data) {
  return res.json({ ok: true, data });
}

function sendError(res, status, message, code) {
  return res.status(status).json({ ok: false, error: { message, code } });
}

function normalizeConfigJson(configJson) {
  if (configJson === undefined || configJson === null) return "{}";
  if (typeof configJson === "string") return configJson;
  return JSON.stringify(configJson);
}

router.get("/", async (req, res) => {
  const tenantId = getTenantId(req);
  if (!tenantId) return sendError(res, 401, "Unauthorized", "UNAUTHORIZED");

  const items = await prisma.tenantPattern.findMany({
    where: { tenantId },
    orderBy: { updatedAt: "desc" },
  });

  return sendOk(res, { items });
});

router.get("/snapshot", async (req, res) => {
  const tenantId = getTenantId(req);
  if (!tenantId) return sendError(res, 401, "Unauthorized", "UNAUTHORIZED");

  const patterns = await prisma.tenantPattern.findMany({
    where: { tenantId, enabled: true },
    orderBy: { updatedAt: "desc" },
  });
  const snapshot = computePatternsSnapshot(patterns);

  return sendOk(res, { snapshot });
});

router.post("/", async (req, res) => {
  const tenantId = getTenantId(req);
  if (!tenantId) return sendError(res, 401, "Unauthorized", "UNAUTHORIZED");

  const { name, tag, type, enabled, score, configJson } = req.body || {};
  if (!name) return sendError(res, 400, "name is required", "VALIDATION_ERROR");
  if (!tag) return sendError(res, 400, "tag is required", "VALIDATION_ERROR");
  if (!type) return sendError(res, 400, "type is required", "VALIDATION_ERROR");
  if (!Number.isFinite(Number(score))) return sendError(res, 400, "score is required", "VALIDATION_ERROR");

  const item = await prisma.tenantPattern.create({
    data: {
      tenantId,
      name: String(name).trim(),
      tag: String(tag).trim(),
      type: String(type).trim(),
      enabled: enabled !== undefined ? Boolean(enabled) : true,
      score: Number(score),
      configJson: normalizeConfigJson(configJson),
    },
  });

  return sendOk(res, item);
});

router.get("/:id", async (req, res) => {
  const tenantId = getTenantId(req);
  if (!tenantId) return sendError(res, 401, "Unauthorized", "UNAUTHORIZED");

  const id = Number(req.params.id);
  const item = await prisma.tenantPattern.findFirst({ where: { id, tenantId } });
  if (!item) return sendError(res, 404, "Pattern not found", "NOT_FOUND");

  return sendOk(res, item);
});

router.put("/:id", async (req, res) => {
  const tenantId = getTenantId(req);
  if (!tenantId) return sendError(res, 401, "Unauthorized", "UNAUTHORIZED");

  const id = Number(req.params.id);
  const existing = await prisma.tenantPattern.findFirst({ where: { id, tenantId } });
  if (!existing) return sendError(res, 404, "Pattern not found", "NOT_FOUND");

  const { name, tag, type, enabled, score, configJson } = req.body || {};
  const item = await prisma.tenantPattern.update({
    where: { id },
    data: {
      name: name !== undefined ? String(name).trim() : existing.name,
      tag: tag !== undefined ? String(tag).trim() : existing.tag,
      type: type !== undefined ? String(type).trim() : existing.type,
      enabled: enabled !== undefined ? Boolean(enabled) : existing.enabled,
      score: score !== undefined ? Number(score) : existing.score,
      configJson: configJson !== undefined ? normalizeConfigJson(configJson) : existing.configJson,
    },
  });

  return sendOk(res, item);
});

router.delete("/:id", async (req, res) => {
  const tenantId = getTenantId(req);
  if (!tenantId) return sendError(res, 401, "Unauthorized", "UNAUTHORIZED");

  const id = Number(req.params.id);
  const existing = await prisma.tenantPattern.findFirst({ where: { id, tenantId } });
  if (!existing) return sendError(res, 404, "Pattern not found", "NOT_FOUND");

  await prisma.tenantPattern.delete({ where: { id } });
  return sendOk(res, { id });
});

export default router;
