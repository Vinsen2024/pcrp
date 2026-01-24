import * as XLSX from "xlsx";
import {
  consumeDecisionIfNeeded,
  resolveReusablePassForeverDecision,
} from "../../services/reviewDecisionService.js";

function readRows(buffer) {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws) return [];
  return XLSX.utils.sheet_to_json(ws, { defval: "" });
}

export async function importTasks({ deps, req }) {
  const taskType = String(req.query.taskType || "").toUpperCase();
  const source = String(req.query.source || "").toUpperCase();

  const allowedTaskTypes = ["ORDER", "PHYSICAL"];
  const allowedSources = ["RBS", "ERP", "PHYSICAL"];
  if (!allowedTaskTypes.includes(taskType)) {
    return { status: 400, body: { error: "invalid taskType" } };
  }
  if (!allowedSources.includes(source)) {
    return { status: 400, body: { error: "invalid source" } };
  }
  if (!req.file?.buffer) {
    return { status: 400, body: { error: "file required" } };
  }

  const rows = readRows(req.file.buffer);
  if (!rows.length) {
    return { status: 400, body: { error: "empty sheet" } };
  }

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

    if (title) {
      await deps.bookRepo.upsertBook({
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

    const ensuredBook = await deps.bookRepo.ensureBookByIsbn({ isbn, title });

    const exists = await deps.taskRepo.findFirstTask({
      where: { taskType, source, isbn, status: { in: ["PENDING", "IN_PROGRESS", "AUTO_APPROVED"] } },
    });
    if (exists) {
      skipped++;
      continue;
    }

    const reusableDecision = await resolveReusablePassForeverDecision({
      deps,
      bookId: ensuredBook.id,
      customerId: null,
    });
    const autoPass = Boolean(reusableDecision);

    const createdTask = await deps.taskRepo.createTask({
      data: {
        taskType,
        source,
        status: autoPass ? "AUTO_APPROVED" : "PENDING",
        isbn,
        bookId: ensuredBook.id,
        machineResult: machineResult || null,
      },
    });

    if (autoPass) {
      await consumeDecisionIfNeeded({ deps, decisionId: reusableDecision.id, reason: "AUTO_APPROVED" });
    }
    created++;
  }

  return { status: 200, body: { ok: true, created, skipped, errorCount: errors.length, errors } };
}
