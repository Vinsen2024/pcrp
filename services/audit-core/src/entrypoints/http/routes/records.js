import express from "express";
import * as XLSX from "xlsx";
import { prisma } from "../../../server/src/services/prisma.js";

const router = express.Router();

function toInt(v, def) {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}

async function resolveIsbnFilter({ title, author, publisher }) {
  if (!title && !author && !publisher) return null;
  const books = await prisma.book.findMany({
    where: {
      AND: [
        title ? { title: { contains: title } } : {},
        author ? { author: { contains: author } } : {},
        publisher ? { publisher: { contains: publisher } } : {},
      ]
    },
    select: { isbn: true }
  });
  return books.map((b) => b.isbn);
}

function buildWhere(params, isbnFilterList) {
  const {
    taskType,
    source,
    isbn,
    reviewer,
    humanResult,
    decision,
    ids,
    timeFrom,
    timeTo,
  } = params;

  const and = [];
  if (reviewer) and.push({ reviewer: { contains: reviewer } });
  if (humanResult) and.push({ humanResult });
  if (decision) and.push({ decision });
  if (isbn) and.push({ isbn: { contains: isbn } });
  if (ids) {
    const list = String(ids)
      .split(',')
      .map((x) => Number(x.trim()))
      .filter((n) => Number.isFinite(n))
    if (list.length === 0) {
      and.push({ id: { in: [-1] } })
    } else {
      and.push({ id: { in: list } })
    }
  }
  if (isbnFilterList) {
    if (isbnFilterList.length === 0) {
      // will yield empty
      and.push({ isbn: { in: ["__NO_MATCH__"] } });
    } else {
      and.push({ isbn: { in: isbnFilterList } });
    }
  }
  if (timeFrom || timeTo) {
    and.push({ createdAt: { gte: timeFrom || undefined, lte: timeTo || undefined } });
  }
  if (taskType || source) {
    and.push({
      task: {
        AND: [taskType ? { taskType } : {}, source ? { source } : {}]
      }
    });
  }
  return { AND: and };
}

// GET /api/records
router.get("/", async (req, res) => {
  const params = {
    taskType: (req.query.taskType || "").toString(),
    source: (req.query.source || "").toString(),
    isbn: (req.query.isbn || "").toString(),
    title: (req.query.title || "").toString(),
    author: (req.query.author || "").toString(),
    publisher: (req.query.publisher || "").toString(),
    reviewer: (req.query.reviewer || "").toString(),
    humanResult: (req.query.humanResult || "").toString(),
    decision: (req.query.decision || "").toString(),
    ids: (req.query.ids || "").toString(),
    timeFrom: req.query.timeFrom ? new Date(req.query.timeFrom.toString()) : null,
    timeTo: req.query.timeTo ? new Date(req.query.timeTo.toString()) : null,
  };

  const page = Math.max(1, toInt(req.query.page, 1));
  const pageSize = Math.min(100, Math.max(1, toInt(req.query.pageSize, 20)));

  const isbnFilterList = await resolveIsbnFilter({
    title: params.title,
    author: params.author,
    publisher: params.publisher,
  });

  const where = buildWhere(params, isbnFilterList);

  const total = await prisma.reviewRecord.count({ where });
  const records = await prisma.reviewRecord.findMany({
    where,
    include: { task: true, attachments: true },
    orderBy: [{ createdAt: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });

  const isbns = [...new Set(records.map((r) => r.isbn))];
  const books = await prisma.book.findMany({ where: { isbn: { in: isbns } } });
  const bookMap = new Map(books.map((b) => [b.isbn, b]));

  const items = records.map((r) => {
    const b = bookMap.get(r.isbn);
    return {
      id: r.id,
      taskId: r.taskId,
      taskType: r.task?.taskType,
      source: r.task?.source,
      isbn: r.isbn,
      book: b
        ? {
            title: b.title,
            author: b.author,
            publisher: b.publisher,
            publishDate: b.publishDate,
            binding: b.binding,
            coverUrl: b.coverUrl,
          }
        : null,
      machineResult: r.machineResult,
      humanResult: r.humanResult,
      decision: r.decision,
      passType: r.passType,
      sensitiveReason: r.sensitiveReason,
      remark: r.remark,
      reviewer: r.reviewer,
      createdAt: r.createdAt,
      attachmentCount: r.attachments?.length || 0,
    };
  });

  res.json({ page, pageSize, total, items });
});

// POST /api/records/:recordId/update
router.post("/:recordId/update", async (req, res) => {
  const recordId = Number(req.params.recordId);
  const operator = req.user?.username;
  const role = req.user?.role;
  if (!operator) return res.status(401).json({ error: "unauthorized" });

  const before = await prisma.reviewRecord.findUnique({
    where: { id: recordId },
    include: { task: true },
  });
  if (!before) return res.status(404).json({ error: "record not found" });
  if (role !== "ADMIN" && before.reviewer !== operator) {
    return res.status(403).json({ error: "forbidden" });
  }

  const { humanResult, decision, sensitiveReason, sensitiveTerms, sensitiveEntities, handleActions, passType, remark, updateReason } = req.body;
  if (!updateReason || String(updateReason).trim().length < 2) {
    return res.status(400).json({ error: "updateReason required" });
  }

  const after = await prisma.reviewRecord.update({
    where: { id: recordId },
    data: {
      humanResult: humanResult ?? before.humanResult,
      decision: decision ?? before.decision,
      sensitiveReason: sensitiveReason ?? before.sensitiveReason,
      sensitiveTerms: sensitiveTerms ?? before.sensitiveTerms,
      sensitiveEntities: sensitiveEntities ?? before.sensitiveEntities,
      handleActions: handleActions ?? before.handleActions,
      passType: passType ?? before.passType,
      remark: remark ?? before.remark,
    },
  });

  // 2.0: keep canonical decision in sync if this record is linked.
  const linked = await prisma.reviewDecision.findFirst({ where: { recordId } });
  if (linked) {
    await prisma.reviewDecision.update({
      where: { id: linked.id },
      data: {
        decision: decision ?? linked.decision,
        passType: passType ?? linked.passType,
        actions: handleActions ?? linked.actions,
        remark: remark ?? linked.remark,
      }
    });
  }

  await prisma.auditLog.create({
    data: {
      entityType: "ReviewRecord",
      entityId: recordId,
      action: "UPDATE",
      before,
      after,
      reason: String(updateReason),
      operator,
    },
  });

  res.json({ ok: true });
});

// GET /api/records/export
router.get("/export", async (req, res) => {
  const params = {
    taskType: (req.query.taskType || "").toString(),
    source: (req.query.source || "").toString(),
    isbn: (req.query.isbn || "").toString(),
    title: (req.query.title || "").toString(),
    author: (req.query.author || "").toString(),
    publisher: (req.query.publisher || "").toString(),
    reviewer: (req.query.reviewer || "").toString(),
    humanResult: (req.query.humanResult || "").toString(),
    decision: (req.query.decision || "").toString(),
    ids: (req.query.ids || "").toString(),
    timeFrom: req.query.timeFrom ? new Date(req.query.timeFrom.toString()) : null,
    timeTo: req.query.timeTo ? new Date(req.query.timeTo.toString()) : null,
  };

  const isbnFilterList = await resolveIsbnFilter({
    title: params.title,
    author: params.author,
    publisher: params.publisher,
  });

  const where = buildWhere(params, isbnFilterList);
  const records = await prisma.reviewRecord.findMany({
    where,
    include: { task: true },
    orderBy: [{ createdAt: "desc" }],
    take: 5000,
  });

  const isbns = [...new Set(records.map((r) => r.isbn))];
  const books = await prisma.book.findMany({ where: { isbn: { in: isbns } } });
  const bookMap = new Map(books.map((b) => [b.isbn, b]));

  const header = [
    "任务类型",
    "来源",
    "ISBN",
    "书名",
    "作者",
    "出版社",
    "出版时间",
    "装帧",
    "机审结果",
    "人审结果",
    "结果应用",
    "敏感原因",
    "通过方式",
    "审读员",
    "审读时间",
    "备注",
  ];

  const rows = records.map((r) => {
    const b = bookMap.get(r.isbn);
    return [
      r.task?.taskType || "",
      r.task?.source || "",
      r.isbn,
      b?.title || "",
      b?.author || "",
      b?.publisher || "",
      b?.publishDate || "",
      b?.binding || "",
      r.machineResult || "",
      r.humanResult || "",
      r.decision || "",
      r.sensitiveReason || "",
      r.passType || "",
      r.reviewer || "",
      r.createdAt ? new Date(r.createdAt).toLocaleString("zh-CN", { hour12: false }) : "",
      r.remark || "",
    ];
  });

  const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "审读结果");
  const out = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

  const filename = "审读结果.xlsx";
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`);
  return res.send(out);
});

export default router;
