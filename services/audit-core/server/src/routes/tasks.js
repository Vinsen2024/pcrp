import express from "express";
import { prisma } from "../services/prisma.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = express.Router();

function toInt(v, def) {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}

// GET /api/tasks
router.get("/", asyncHandler(async (req, res) => {
  const taskType = (req.query.taskType || "").toString();
  const source = (req.query.source || "").toString();
  const status = (req.query.status || "").toString();

  const isbn = (req.query.isbn || "").toString();
  const title = (req.query.title || "").toString();
  const author = (req.query.author || "").toString();
  const publisher = (req.query.publisher || "").toString();

  const page = Math.max(1, toInt(req.query.page, 1));
  const pageSize = Math.min(100, Math.max(1, toInt(req.query.pageSize, 20)));

  // Book filters: we do a 2-step filter so we can search by title/author/publisher
  let isbnFilterList = null;
  if (title || author || publisher) {
    const books = await prisma.book.findMany({
      where: {
        AND: [
          title ? { title: { contains: title } } : {},
          author ? { author: { contains: author } } : {},
          publisher ? { publisher: { contains: publisher } } : {}
        ]
      },
      select: { isbn: true }
    });
    isbnFilterList = books.map(b => b.isbn);
    if (isbnFilterList.length === 0) {
      return res.json({ page, pageSize, total: 0, items: [] });
    }
  }

  const statusFilter =
    status === "PENDING"
      ? { in: ["PENDING", "IN_PROGRESS"] }
      : status
      ? status
      : undefined;

  const where = {
    AND: [
      taskType ? { taskType } : {},
      source ? { source } : {},
      statusFilter ? { status: statusFilter } : {},
      isbn ? { isbn: { contains: isbn } } : {},
      isbnFilterList ? { isbn: { in: isbnFilterList } } : {}
    ]
  };

  const total = await prisma.reviewTask.count({ where });
  const tasks = await prisma.reviewTask.findMany({
    where,
    orderBy: [{ createdAt: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize
  });

  const isbns = [...new Set(tasks.map(t => t.isbn))];
  const books = await prisma.book.findMany({ where: { isbn: { in: isbns } } });
  const bookMap = new Map(books.map(b => [b.isbn, b]));

  // Attach book and latest record (if DONE)
  const taskIds = tasks.map(t => t.id);
  const latestRecords = await prisma.reviewRecord.findMany({
    where: { taskId: { in: taskIds } },
    orderBy: [{ createdAt: "desc" }]
  });
  const latestMap = new Map();
  for (const r of latestRecords) {
    if (!latestMap.has(r.taskId)) latestMap.set(r.taskId, r);
  }

  const items = tasks.map(t => ({
    id: t.id,
    taskType: t.taskType,
    source: t.source,
    status: t.status,
    isbn: t.isbn,
    usePlatformData: t.usePlatformData,
    book: bookMap.get(t.isbn) ? {
      title: bookMap.get(t.isbn).title,
      author: bookMap.get(t.isbn).author,
      publisher: bookMap.get(t.isbn).publisher,
      publishDate: bookMap.get(t.isbn).publishDate,
      binding: bookMap.get(t.isbn).binding,
      coverUrl: bookMap.get(t.isbn).coverUrl
    } : null,
    machineResult: t.machineResult,
    lockedBy: t.lockedBy,
    lockedAt: t.lockedAt,
    createdAt: t.createdAt,
    latestRecord: latestMap.get(t.id) ? {
      id: latestMap.get(t.id).id,
      humanResult: latestMap.get(t.id).humanResult,
      passType: latestMap.get(t.id).passType,
      reviewer: latestMap.get(t.id).reviewer,
      createdAt: latestMap.get(t.id).createdAt
    } : null
  }));

  res.json({ page, pageSize, total, items });
}));

// GET /api/tasks/:taskId
router.get("/:taskId", asyncHandler(async (req, res) => {
  const taskId = Number(req.params.taskId);
  const task = await prisma.reviewTask.findUnique({ where: { id: taskId } });
  if (!task) return res.status(404).json({ error: "task not found" });

  const book = await prisma.book.findUnique({ where: { isbn: task.isbn } });
  res.json({
    id: task.id,
    taskType: task.taskType,
    source: task.source,
    status: task.status,
    isbn: task.isbn,
    usePlatformData: task.usePlatformData,
    book: book ? {
      title: book.title,
      author: book.author,
      publisher: book.publisher,
      publishDate: book.publishDate,
      binding: book.binding,
      coverUrl: book.coverUrl
    } : null,
    machineResult: task.machineResult,
    lockedBy: task.lockedBy,
    lockedAt: task.lockedAt,
    createdAt: task.createdAt,
    latestRecord: null,
  });
}));

// GET /api/tasks/:taskId/attachments
router.get("/:taskId/attachments", asyncHandler(async (req, res) => {
  const taskId = Number(req.params.taskId);
  const task = await prisma.reviewTask.findUnique({ where: { id: taskId } });
  if (!task) return res.status(404).json({ error: "task not found" });

  const sessions = await prisma.uploadSession.findMany({
    where: { boundTaskId: taskId },
    select: { id: true }
  });
  const sessionIds = sessions.map((s) => s.id);

  const records = await prisma.reviewRecord.findMany({
    where: { taskId },
    select: { id: true }
  });
  const recordIds = records.map((r) => r.id);

  const conditions = [];
  if (sessionIds.length) conditions.push({ uploadSessionId: { in: sessionIds } });
  if (recordIds.length) conditions.push({ recordId: { in: recordIds } });

  if (conditions.length === 0) {
    return res.json([]);
  }

  const attachments = await prisma.reviewAttachment.findMany({
    where: { OR: conditions },
    orderBy: { createdAt: "asc" }
  });

  res.json(attachments);
}));

// DELETE /api/tasks/:taskId/attachments/:attachmentId
router.delete("/:taskId/attachments/:attachmentId", asyncHandler(async (req, res) => {
  const taskId = Number(req.params.taskId);
  const attachmentId = Number(req.params.attachmentId);
  const task = await prisma.reviewTask.findUnique({ where: { id: taskId } });
  if (!task) return res.status(404).json({ error: "task not found" });

  const attachment = await prisma.reviewAttachment.findUnique({ where: { id: attachmentId } });
  if (!attachment) return res.status(404).json({ error: "attachment not found" });

  const sessions = await prisma.uploadSession.findMany({
    where: { boundTaskId: taskId },
    select: { id: true }
  });
  const sessionIds = sessions.map((s) => s.id);

  const records = await prisma.reviewRecord.findMany({
    where: { taskId },
    select: { id: true }
  });
  const recordIds = records.map((r) => r.id);

  const allowed =
    (attachment.uploadSessionId && sessionIds.includes(attachment.uploadSessionId)) ||
    (attachment.recordId && recordIds.includes(attachment.recordId));

  if (!allowed) return res.status(403).json({ error: "attachment not linked to task" });

  await prisma.reviewAttachment.delete({ where: { id: attachmentId } });
  res.json({ ok: true });
}));

// POST /api/tasks/:taskId/lock
router.post("/:taskId/lock", asyncHandler(async (req, res) => {
  const taskId = Number(req.params.taskId);
  const userId = String(req.user.id);

  const task = await prisma.reviewTask.findUnique({ where: { id: taskId } });
  if (!task) return res.status(404).json({ error: "task not found" });

  if (task.lockedBy && task.lockedBy !== userId) {
    return res.status(409).json({ error: `locked by ${task.lockedBy}` });
  }

  const updated = await prisma.reviewTask.update({
    where: { id: taskId },
    data: { lockedBy: userId, lockedAt: new Date(), status: task.status === "PENDING" ? "IN_PROGRESS" : task.status }
  });

  res.json({ ok: true, lockedBy: updated.lockedBy, lockedAt: updated.lockedAt });
}));

// POST /api/tasks/:taskId/unlock
router.post("/:taskId/unlock", asyncHandler(async (req, res) => {
  const taskId = Number(req.params.taskId);
  const userId = String(req.user.id);

  const task = await prisma.reviewTask.findUnique({ where: { id: taskId } });
  if (!task) return res.status(404).json({ error: "task not found" });

  if (task.lockedBy && task.lockedBy !== userId) {
    return res.status(403).json({ error: "not lock owner" });
  }

  await prisma.reviewTask.update({
    where: { id: taskId },
    data: { lockedBy: null, lockedAt: null, status: task.status === "IN_PROGRESS" ? "PENDING" : task.status }
  });

  res.json({ ok: true });
}));

// POST /api/tasks/:taskId/submit
router.post("/:taskId/submit", asyncHandler(async (req, res) => {
  const taskId = Number(req.params.taskId);
  const userId = String(req.user.id);

  const task = await prisma.reviewTask.findUnique({ where: { id: taskId } });
  if (!task) return res.status(404).json({ error: "task not found" });

  if (task.lockedBy && task.lockedBy !== userId) {
    return res.status(403).json({ error: "not lock owner" });
  }

  const {
    machineResult,
    humanResult,
    decision,
    sensitiveReason,
    sensitiveTerms,
    sensitiveEntities,
    sensitiveTopics,
    handleActions,
    passType,
    remark,
    uploadSessionId
  } = req.body;

  if (!decision || !passType) {
    return res.status(400).json({ error: "decision and passType are required" });
  }

  // humanResult becomes "risk level" in 2.0; keep optional for backward compatibility

  // minimal rule: if humanResult starts with BLACK or GRAY, require sensitiveReason
  if (humanResult && (String(humanResult).includes("BLACK") || String(humanResult).includes("GRAY")) && !sensitiveReason) {
    return res.status(400).json({ error: "sensitiveReason required for BLACK/GRAY" });
  }

  const record = await prisma.reviewRecord.create({
    data: {
      taskId,
      isbn: task.isbn,
      machineResult: machineResult || task.machineResult,
      humanResult: humanResult || "",
      decision,
      sensitiveReason: sensitiveReason || null,
      sensitiveTerms: sensitiveTerms || [],
      sensitiveEntities: sensitiveEntities || [],
      sensitiveTopics: sensitiveTopics || [],
      handleActions: handleActions || {},
      passType,
      remark: remark || null,
      reviewer: userId
    }
  });

  // create canonical decision for this ISBN (2.0)
  await prisma.reviewDecision.create({
    data: {
      isbn: task.isbn,
      decision,
      passType,
      actions: handleActions || {},
      remark: remark || null,
      reviewer: userId,
      recordId: record.id
    }
  });

  // create risk signals (2.0)
  const signals = [];
  if (machineResult || task.machineResult) {
    signals.push({
      isbn: task.isbn,
      recordId: record.id,
      dimension: "MACHINE_RESULT",
      evidence: { raw: machineResult || task.machineResult },
      source: "machine"
    });
  }
  if (sensitiveReason) {
    signals.push({
      isbn: task.isbn,
      recordId: record.id,
      dimension: "SENSITIVE_REASON",
      evidence: { text: sensitiveReason },
      source: "human"
    });
  }
  if (Array.isArray(sensitiveTerms)) {
    for (const t of sensitiveTerms) {
      const term = (t && t.term) ? String(t.term) : String(t || "");
      if (!term) continue;
      signals.push({
        isbn: task.isbn,
        recordId: record.id,
        dimension: "SENSITIVE_TERM",
        evidence: t && t.term ? t : { term },
        source: "human"
      });
    }
  }
  if (Array.isArray(sensitiveEntities)) {
    for (const e of sensitiveEntities) {
      const type = e?.type ? String(e.type) : "";
      const value = e?.value ? String(e.value) : "";
      if (!type || !value) continue;
      signals.push({
        isbn: task.isbn,
        recordId: record.id,
        dimension: "SENSITIVE_ENTITY",
        evidence: { type, value },
        source: "human"
      });
    }
  }
  if (Array.isArray(sensitiveTopics)) {
    for (const t of sensitiveTopics) {
      const topic = t?.topic ? String(t.topic) : "";
      if (!topic) continue;
      signals.push({
        isbn: task.isbn,
        recordId: record.id,
        dimension: "SENSITIVE_TOPIC",
        evidence: { topic, note: t?.note ? String(t.note) : "" },
        source: "human"
      });
    }
  }
  if (signals.length) {
    await prisma.riskSignal.createMany({ data: signals });
  }

  // attach session files to record if provided
  if (uploadSessionId) {
    const session = await prisma.uploadSession.findUnique({ where: { id: uploadSessionId } });
    if (session && session.boundTaskId === taskId) {
      await prisma.reviewAttachment.updateMany({
        where: { uploadSessionId, recordId: null },
        data: { recordId: record.id }
      });
    }
  }

  await prisma.reviewTask.update({
    where: { id: taskId },
    data: { status: "DONE", lockedBy: null, lockedAt: null, machineResult: machineResult || task.machineResult }
  });

  await prisma.auditLog.create({
    data: {
      entityType: "ReviewTask",
      entityId: taskId,
      action: "SUBMIT",
      before: task,
      after: { status: "DONE" },
      operator: userId
    }
  });

  res.json({ ok: true, record: { id: record.id, taskId, isbn: task.isbn, decision: record.decision, humanResult: record.humanResult, reviewer: record.reviewer, createdAt: record.createdAt } });
}));

export default router;
