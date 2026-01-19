import express from "express";
import { prisma } from "../services/prisma.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = express.Router();

function toInt(v, def) {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}

// GET /api/signals
// Query risk signals by ISBN (and optional recordId).
router.get("/", asyncHandler(async (req, res) => {
  const isbn = (req.query.isbn || "").toString();
  const recordId = req.query.recordId ? Number(req.query.recordId) : null;
  const page = Math.max(1, toInt(req.query.page, 1));
  const pageSize = Math.min(200, Math.max(1, toInt(req.query.pageSize, 50)));

  const where = {
    ...(isbn ? { isbn: { contains: isbn } } : {}),
    ...(recordId ? { recordId } : {}),
  };

  const total = await prisma.riskSignal.count({ where });
  const items = await prisma.riskSignal.findMany({
    where,
    orderBy: [{ createdAt: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });

  res.json({ page, pageSize, total, items });
}));

export default router;
