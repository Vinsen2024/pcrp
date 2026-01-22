import express from "express";
import { prisma } from "../../../server/src/services/prisma.js";
import { asyncHandler } from "../../../server/src/utils/asyncHandler.js";

const router = express.Router();

function toInt(v, def) {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}

// GET /api/decisions
// Query canonical review decisions by ISBN.
router.get("/", asyncHandler(async (req, res) => {
  const isbn = (req.query.isbn || "").toString();
  const page = Math.max(1, toInt(req.query.page, 1));
  const pageSize = Math.min(100, Math.max(1, toInt(req.query.pageSize, 20)));

  const where = {
    ...(isbn ? { isbn: { contains: isbn } } : {}),
  };

  const total = await prisma.reviewDecision.count({ where });
  const items = await prisma.reviewDecision.findMany({
    where,
    orderBy: [{ createdAt: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      id: true,
      isbn: true,
      decision: true,
      passType: true,
      actions: true,
      remark: true,
      reviewer: true,
      recordId: true,
      createdAt: true,
    },
  });

  res.json({ page, pageSize, total, items });
}));

export default router;
