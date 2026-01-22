import express from "express";
import multer from "multer";
import * as XLSX from "xlsx";
import { prisma } from "../../../server/src/services/prisma.js";
import { requireRoleAny } from "../middleware/auth.js";

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

function templateWorkbook() {
  const headers = ["ISBN(必填)", "书名", "作者", "出版社", "机审结果", "出版时间", "装帧", "封面图"];
  const ws = XLSX.utils.aoa_to_sheet([headers]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "导入模板");
  return wb;
}

function readRows(buffer) {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws) return [];
  return XLSX.utils.sheet_to_json(ws, { defval: "" });
}

// GET /api/import/template?taskType=ORDER&source=RBS
router.get("/template", requireRoleAny(["ADMIN", "TENANT_ADMIN"]), async (req, res) => {
  const taskType = String(req.query.taskType || "").toUpperCase();
  const source = String(req.query.source || "").toUpperCase();

  const allowedTaskTypes = ["ORDER", "PHYSICAL"];
  const allowedSources = ["RBS", "ERP", "PHYSICAL"];
  if (!allowedTaskTypes.includes(taskType)) return res.status(400).json({ error: "invalid taskType" });
  if (!allowedSources.includes(source)) return res.status(400).json({ error: "invalid source" });

  const wb = templateWorkbook();
  const out = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  const filename = `${taskType}-${source}-导入模板.xlsx`;
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`);
  return res.send(out);
});

// POST /api/import/tasks?taskType=ORDER&source=RBS (multipart: file)
router.post("/tasks", requireRoleAny(["ADMIN", "TENANT_ADMIN"]), upload.single("file"), async (req, res) => {
  const taskType = String(req.query.taskType || "").toUpperCase();
  const source = String(req.query.source || "").toUpperCase();

  const allowedTaskTypes = ["ORDER", "PHYSICAL"];
  const allowedSources = ["RBS", "ERP", "PHYSICAL"];
  if (!allowedTaskTypes.includes(taskType)) return res.status(400).json({ error: "invalid taskType" });
  if (!allowedSources.includes(source)) return res.status(400).json({ error: "invalid source" });
  if (!req.file?.buffer) return res.status(400).json({ error: "file required" });

  const rows = readRows(req.file.buffer);
  if (!rows.length) return res.status(400).json({ error: "empty sheet" });

  let created = 0;
  let skipped = 0;
  const errors = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const isbn = String(r["ISBN(必填)"] || r["ISBN"] || r["isbn"] || "").trim();
    const title = String(r["书名"] || "").trim();
    const author = String(r["作者"] || "").trim();
    const publisher = String(r["出版社"] || "").trim();
    const machineResult = String(r["机审结果"] || "").trim();
    const publishDate = String(r["出版时间"] || "").trim();
    const binding = String(r["装帧"] || "").trim();
    const coverUrl = String(r["封面图"] || "").trim();

    if (!isbn) {
      errors.push({ row: i + 2, error: "ISBN 不能为空" });
      continue;
    }

    // upsert book (只要有书名就写入；你也可以改成“只要 ISBN 就写入”)
    if (title) {
      await prisma.book.upsert({
        where: { isbn },
        update: {
          title,
          author: author || null,
          publisher: publisher || null,
          publishDate: publishDate || null,
          binding: binding || null,
          coverUrl: coverUrl || null,
        },
        create: {
          isbn,
          title,
          author: author || null,
          publisher: publisher || null,
          publishDate: publishDate || null,
          binding: binding || null,
          coverUrl: coverUrl || null,
        },
      });
    }

    const exists = await prisma.reviewTask.findFirst({
      where: { taskType, source, isbn, status: { in: ["PENDING", "IN_PROGRESS"] } },
    });
    if (exists) {
      skipped++;
      continue;
    }

    // 2.0: if the latest canonical decision is PASS + PERMANENT, auto-finish the task.
    const latestDecision = await prisma.reviewDecision.findFirst({
      where: { isbn },
      orderBy: [{ createdAt: "desc" }],
    });

    const autoPass = !!(
      latestDecision &&
      latestDecision.decision === "PASS" &&
      latestDecision.passType === "PERMANENT"
    );

    const createdTask = await prisma.reviewTask.create({
      data: {
        taskType,
        source,
        status: autoPass ? "DONE" : "PENDING",
        isbn,
        machineResult: machineResult || null,
      },
    });

    if (autoPass) {
      const record = await prisma.reviewRecord.create({
        data: {
          taskId: createdTask.id,
          isbn,
          machineResult: machineResult || null,
          humanResult: "AUTO",
          decision: "PASS",
          passType: "PERMANENT",
          handleActions: {},
          sensitiveTerms: [],
          sensitiveReason: null,
          remark: "永久通过（系统自动放行）",
          reviewer: "SYSTEM",
        },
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
        },
      });
    }
    created++;
  }

  return res.json({ ok: true, created, skipped, errorCount: errors.length, errors });
});

export default router;
