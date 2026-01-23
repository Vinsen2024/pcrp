import express from "express";
import { prisma } from "../../audit-core/src/infrastructure/persistence/prisma/client.js";
import { recordUsage } from "../../audit-core/server/src/services/metering.js";

const router = express.Router();

async function getEnabledFields() {
  return prisma.platformBookField.findMany({
    where: { enabled: true },
    orderBy: [{ sort: "asc" }, { id: "asc" }]
  });
}

function normalizeData(fields, data) {
  const normalized = {};
  for (const field of fields) {
    normalized[field.key] = data?.[field.key] ?? null;
  }
  return normalized;
}

async function getUserBookSnapshot(isbn, fields) {
  const book = await prisma.book.findUnique({ where: { isbn } });
  if (!book) return normalizeData(fields, {});
  return normalizeData(fields, {
    title: book.title,
    author: book.author,
    publisher: book.publisher,
    publishDate: book.publishDate,
    binding: book.binding
  });
}

// GET /api/platform-books/fields
router.get("/fields", async (req, res) => {
  const fields = await getEnabledFields();
  const usageId = await recordUsage({ req, serviceName: "PLATFORM_MASTER_DATA", mode: "fields" });
  res.json({ items: fields, usageId });
});

// GET /api/platform-books/:isbn?taskId=1
router.get("/:isbn", async (req, res) => {
  const isbn = String(req.params.isbn || "").trim();
  const taskId = Number(req.query.taskId);
  if (!isbn) return res.status(400).json({ error: "isbn required" });
  if (!taskId) return res.status(400).json({ error: "taskId required" });

  const task = await prisma.reviewTask.findUnique({ where: { id: taskId } });
  if (!task) return res.status(404).json({ error: "task not found" });
  if (!task.usePlatformData) return res.status(403).json({ error: "platform data not enabled" });

  const fields = await getEnabledFields();
  const platformBook = await prisma.platformBook.findUnique({ where: { isbn } });
  if (platformBook) {
    const usageId = await recordUsage({ req, serviceName: "PLATFORM_MASTER_DATA", mode: "enhance" });
    return res.json({
      enabled: true,
      usageId,
      source: "MASTER",
      fields,
      data: normalizeData(fields, platformBook.data)
    });
  }

  const pending = await prisma.platformBookPending.findFirst({
    where: { isbn, status: "PENDING" },
    orderBy: [{ updatedAt: "desc" }]
  });

  if (pending) {
    const usageId = await recordUsage({ req, serviceName: "PLATFORM_MASTER_DATA", mode: "enhance" });
    return res.json({
      enabled: true,
      usageId,
      source: "PENDING",
      fields,
      data: normalizeData(fields, pending.data)
    });
  }

  const usageId = await recordUsage({ req, serviceName: "PLATFORM_MASTER_DATA", mode: "enhance" });
  return res.json({ enabled: true, usageId, source: "NONE", fields, data: normalizeData(fields, {}) });
});

// POST /api/platform-books/enhance
router.post("/enhance", async (req, res) => {
  const { taskId, enable = true } = req.body || {};
  const id = Number(taskId);
  if (!id) return res.status(400).json({ error: "taskId required" });

  const task = await prisma.reviewTask.findUnique({ where: { id } });
  if (!task) return res.status(404).json({ error: "task not found" });

  if (!enable) {
    await prisma.reviewTask.update({
      where: { id },
      data: { usePlatformData: false }
    });
    return res.json({ enabled: false });
  }

  await prisma.reviewTask.update({
    where: { id },
    data: { usePlatformData: true }
  });

  const fields = await getEnabledFields();
  const platformBook = await prisma.platformBook.findUnique({ where: { isbn: task.isbn } });
  if (platformBook) {
    const fieldsUsed = Object.keys(platformBook.data || {});
    const operator = req.user?.username || req.user?.sub || req.user?.id || "unknown";
    const usage = await prisma.platformDataUsage.create({
      data: {
        taskId: id,
        isbn: task.isbn,
        mode: "MASTER_DB",
        status: "HIT",
        billable: true,
        operator,
        fieldsUsed
      }
    });

    const usageId = await recordUsage({ req, serviceName: "PLATFORM_MASTER_DATA", mode: "enhance" });
    return res.json({
      enabled: true,
      usageId,
      source: "MASTER",
      fields,
      data: normalizeData(fields, platformBook.data)
    });
  }

  let pending = await prisma.platformBookPending.findFirst({
    where: { isbn: task.isbn, status: "PENDING" },
    orderBy: [{ updatedAt: "desc" }]
  });

  if (!pending) {
    const snapshot = await getUserBookSnapshot(task.isbn, fields);
    pending = await prisma.platformBookPending.create({
      data: {
        isbn: task.isbn,
        data: snapshot,
        source: "SCRAPE",
        status: "PENDING"
      }
    });
  }

  const usage = await prisma.platformDataUsage.create({
    data: {
      taskId: id,
      isbn: task.isbn,
      mode: "SCRAPE",
      status: "PENDING",
      billable: true,
      operator: req.user?.username || req.user?.sub || req.user?.id || "unknown",
      fieldsUsed: Object.keys(pending.data || {})
    }
  });

  const usageId = await recordUsage({ req, serviceName: "PLATFORM_MASTER_DATA", mode: "enhance" });
  return res.json({
    enabled: true,
    usageId,
    source: "PENDING",
    fields,
    data: normalizeData(fields, pending.data)
  });
});

export default router;
