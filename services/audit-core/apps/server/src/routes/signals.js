import express from "express";
import { prisma } from "../services/prisma.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = express.Router();

function toInt(v, def) {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}

function normalizeQueryValues(raw) {
  if (!raw) return [];
  const values = Array.isArray(raw) ? raw : [raw];
  return values
    .flatMap((value) => String(value || "").split(","))
    .map((value) => value.trim())
    .filter(Boolean);
}

function parseEvidenceOrigin(evidence) {
  if (!evidence) return null;
  let parsed = null;
  if (typeof evidence === "string") {
    try {
      parsed = JSON.parse(evidence);
    } catch {
      parsed = null;
    }
  } else if (typeof evidence === "object") {
    parsed = evidence;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const origin = typeof parsed.origin === "string" ? parsed.origin : null;
  if (origin) return origin.toUpperCase();
  const nested = parsed.context;
  if (typeof nested === "string") {
    try {
      const nestedParsed = JSON.parse(nested);
      if (nestedParsed && typeof nestedParsed.origin === "string") {
        return nestedParsed.origin.toUpperCase();
      }
    } catch {
      return null;
    }
  }
  if (nested && typeof nested === "object" && typeof nested.origin === "string") {
    return nested.origin.toUpperCase();
  }
  return null;
}

// GET /api/signals
// Query risk signals by ISBN (and optional recordId).
router.get("/", asyncHandler(async (req, res) => {
  const isbn = (req.query.isbn || "").toString();
  const recordId = req.query.recordId ? Number(req.query.recordId) : null;
  const page = Math.max(1, toInt(req.query.page, 1));
  const pageSize = Math.min(200, Math.max(1, toInt(req.query.pageSize, 50)));
  const dimensions = normalizeQueryValues(req.query.dimension).map((value) => value.toUpperCase());
  const sources = normalizeQueryValues(req.query.source).map((value) => value.toLowerCase());
  const origin = req.query.origin ? String(req.query.origin).trim().toUpperCase() : "";

  const where = {
    ...(isbn ? { isbn: { contains: isbn } } : {}),
    ...(recordId ? { recordId } : {}),
    ...(dimensions.length ? { dimension: { in: dimensions } } : {}),
    ...(sources.length ? { source: { in: sources } } : {}),
  };

  let items = [];
  let total = 0;
  if (origin) {
    const allItems = await prisma.riskSignal.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
    });
    const filtered = allItems.filter((item) => parseEvidenceOrigin(item.evidence) === origin);
    total = filtered.length;
    items = filtered.slice((page - 1) * pageSize, page * pageSize);
  } else {
    total = await prisma.riskSignal.count({ where });
    items = await prisma.riskSignal.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
  }

  res.json({ page, pageSize, total, items });
}));

export default router;
