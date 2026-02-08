import {
  consumeDecisionIfNeeded,
  resolveReusablePassForeverDecision,
} from "../../services/reviewDecisionService.js";

const ALLOWED_TASK_TYPES = ["ORDER", "PHYSICAL"];
const ALLOWED_SOURCES = ["RBS", "ERP", "PHYSICAL"];

function normalizeString(value) {
  return String(value || "").trim();
}

function validatePayload(payload) {
  const taskType = normalizeString(payload.taskType).toUpperCase();
  const source = normalizeString(payload.source).toUpperCase();
  const isbn = normalizeString(payload.isbn);
  const title = normalizeString(payload.title);

  if (!ALLOWED_TASK_TYPES.includes(taskType)) {
    return { error: "任务类型不合法" };
  }
  if (!ALLOWED_SOURCES.includes(source)) {
    return { error: "任务来源不合法" };
  }
  if (taskType === "ORDER" && source === "PHYSICAL") {
    return { error: "订单任务来源需为 RBS/ERP" };
  }
  if (taskType === "PHYSICAL" && source !== "PHYSICAL") {
    return { error: "实物任务来源需为 PHYSICAL" };
  }
  if (!isbn) return { error: "ISBN 不能为空" };
  if (!title) return { error: "书名不能为空" };
  return { taskType, source, isbn, title };
}

export async function createManualTask({ deps, req }) {
  const { taskRepo, bookRepo } = deps;
  const payload = req.body || {};
  const normalized = validatePayload(payload);
  if (normalized.error) {
    return { status: 400, body: { error: normalized.error } };
  }

  const {
    taskType,
    source,
    isbn,
    title,
  } = normalized;

  const coverUrls = Array.isArray(payload.coverUrls) ? payload.coverUrls.filter(Boolean) : [];
  const coverUrl = normalizeString(payload.coverUrl || coverUrls[0] || "");

  await bookRepo.upsertBook({
    where: { isbn },
    update: {
      title,
      author: normalizeString(payload.author) || null,
      editor: normalizeString(payload.editor) || null,
      translator: normalizeString(payload.translator) || null,
      publisher: normalizeString(payload.publisher) || null,
      publishDate: normalizeString(payload.publishDate) || null,
      language: normalizeString(payload.language) || null,
      publishCountry: normalizeString(payload.publishCountry) || null,
      dimension: normalizeString(payload.dimension) || null,
      subject: normalizeString(payload.subject) || null,
      audience: normalizeString(payload.audience) || null,
      summary: normalizeString(payload.summary) || null,
      authorIntro: normalizeString(payload.authorIntro) || null,
      catalog: normalizeString(payload.catalog) || null,
      otherInfo: normalizeString(payload.otherInfo) || null,
      binding: normalizeString(payload.binding) || null,
      coverUrl: coverUrl || null,
    },
    create: {
      isbn,
      title,
      author: normalizeString(payload.author) || null,
      editor: normalizeString(payload.editor) || null,
      translator: normalizeString(payload.translator) || null,
      publisher: normalizeString(payload.publisher) || null,
      publishDate: normalizeString(payload.publishDate) || null,
      language: normalizeString(payload.language) || null,
      publishCountry: normalizeString(payload.publishCountry) || null,
      dimension: normalizeString(payload.dimension) || null,
      subject: normalizeString(payload.subject) || null,
      audience: normalizeString(payload.audience) || null,
      summary: normalizeString(payload.summary) || null,
      authorIntro: normalizeString(payload.authorIntro) || null,
      catalog: normalizeString(payload.catalog) || null,
      otherInfo: normalizeString(payload.otherInfo) || null,
      binding: normalizeString(payload.binding) || null,
      coverUrl: coverUrl || null,
    },
  });

  const ensuredBook = await bookRepo.ensureBookByIsbn({ isbn, title });

  const exists = await taskRepo.findFirstTask({
    where: { taskType, source, isbn, status: { in: ["PENDING", "IN_PROGRESS", "AUTO_APPROVED"] } },
  });
  if (exists) {
    return { status: 409, body: { error: "该 ISBN 已存在待审任务" } };
  }

  const reusableDecision = await resolveReusablePassForeverDecision({
    deps,
    bookId: ensuredBook.id,
    customerId: null,
  });
  const autoPass = Boolean(reusableDecision);

  const createdTask = await taskRepo.createTask({
    data: {
      taskType,
      source,
      status: autoPass ? "AUTO_APPROVED" : "PENDING",
      isbn,
      bookId: ensuredBook.id,
      machineResult: normalizeString(payload.machineResult) || null,
    },
  });

  if (autoPass) {
    await consumeDecisionIfNeeded({ deps, decisionId: reusableDecision.id, reason: "AUTO_APPROVED" });
  }

  return { status: 200, body: { ok: true, taskId: createdTask.id } };
}
