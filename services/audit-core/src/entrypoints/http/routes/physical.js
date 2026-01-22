import express from "express";
import { prisma } from "../../../server/src/services/prisma.js";

const router = express.Router();

// POST /api/physical/search { code: isbn }
router.post("/search", async (req, res) => {
  const code = (req.body.code || "").toString().trim();
  if (!code) return res.status(400).json({ error: "code required" });

  const isbn = code; // MVP: treat as isbn

  const book = await prisma.book.findUnique({ where: { isbn } });

  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const latestRecords = await prisma.reviewRecord.findMany({
    where: {
      isbn,
      task: { taskType: "PHYSICAL" },
      createdAt: { gte: since }
    },
    include: { task: true, attachments: true },
    orderBy: [{ createdAt: "desc" }],
    take: 20
  });

  const openTask = await prisma.reviewTask.findFirst({
    where: {
      taskType: "PHYSICAL",
      isbn,
      status: { in: ["PENDING", "IN_PROGRESS"] }
    },
    orderBy: [{ createdAt: "desc" }]
  });

  // If no open task, create one on demand for quick workflow
  let ensuredTask = openTask;
  if (!ensuredTask) {
    const latestDecision = await prisma.reviewDecision.findFirst({
      where: { isbn },
      orderBy: [{ createdAt: "desc" }]
    });
    const autoPass = !!(
      latestDecision &&
      latestDecision.decision === "PASS" &&
      latestDecision.passType === "PERMANENT"
    );

    ensuredTask = await prisma.reviewTask.create({
      data: { taskType: "PHYSICAL", source: "PHYSICAL", status: autoPass ? "DONE" : "PENDING", isbn }
    });

    if (autoPass) {
      const record = await prisma.reviewRecord.create({
        data: {
          taskId: ensuredTask.id,
          isbn,
          humanResult: "AUTO",
          decision: "PASS",
          passType: "PERMANENT",
          handleActions: {},
          sensitiveTerms: [],
          sensitiveReason: null,
          remark: "永久通过（系统自动放行）",
          reviewer: "SYSTEM",
        }
      });
      await prisma.reviewDecision.create({
        data: {
          isbn,
          decision: "PASS",
          passType: "PERMANENT",
          actions: {},
          remark: "永久通过（系统自动放行）",
          reviewer: "SYSTEM",
          recordId: record.id,
        }
      });
    }
  }

  res.json({
    book,
    openTask: ensuredTask ? { taskId: ensuredTask.id, status: ensuredTask.status } : null,
    latestRecords: latestRecords.map(r => ({
      id: r.id,
      taskId: r.taskId,
      humanResult: r.humanResult,
      passType: r.passType,
      reviewer: r.reviewer,
      createdAt: r.createdAt,
      attachmentCount: r.attachments?.length || 0
    }))
  });
});

export default router;
