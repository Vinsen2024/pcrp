import express from "express";
import { prisma } from "../services/prisma.js";

const router = express.Router();

function toInt(v, def) {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}

const replacementMap = {
  a: ["a", "@", "4"],
  b: ["b", "8"],
  e: ["e", "3"],
  i: ["i", "1", "!"],
  l: ["l", "1", "|"],
  o: ["o", "0"],
  s: ["s", "$", "5"],
  t: ["t", "7"],
};

function escapeRegex(input) {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildVariantRegex(term) {
  const chars = Array.from(term);
  const parts = chars.map((ch) => {
    const lower = ch.toLowerCase();
    const replacements = replacementMap[lower];
    if (replacements) {
      return `(?:${replacements.map(escapeRegex).join("|")})`;
    }
    return escapeRegex(ch);
  });
  const pattern = parts.join("[\\s\\W_]*");
  return new RegExp(pattern, "gi");
}

function buildContext(text, index, length, radius = 15) {
  const start = Math.max(0, index - radius);
  const end = Math.min(text.length, index + length + radius);
  return text.slice(start, end);
}

function normalizeMachineResult(hitCount) {
  if (hitCount === 0) return "WHITE_0";
  return "YELLOW_1";
}

async function ensurePolicy() {
  const existing = await prisma.machineReviewPolicy.findFirst();
  if (existing) return existing;
  return prisma.machineReviewPolicy.create({
    data: { enabled: true, autoRun: true, quota: 9999 },
  });
}

router.get("/config", async (_req, res) => {
  const policy = await ensurePolicy();
  const usedCount = await prisma.machineReviewJob.count();
  res.json({
    id: policy.id,
    enabled: policy.enabled,
    autoRun: policy.autoRun,
    quota: policy.quota,
    usedCount,
    updatedAt: policy.updatedAt,
  });
});

router.put("/config", async (req, res) => {
  const { enabled, autoRun, quota } = req.body || {};
  const policy = await ensurePolicy();
  const updated = await prisma.machineReviewPolicy.update({
    where: { id: policy.id },
    data: {
      enabled: enabled !== undefined ? Boolean(enabled) : policy.enabled,
      autoRun: autoRun !== undefined ? Boolean(autoRun) : policy.autoRun,
      quota: quota !== undefined ? Number(quota) : policy.quota,
    },
  });
  const usedCount = await prisma.machineReviewJob.count();
  res.json({
    id: updated.id,
    enabled: updated.enabled,
    autoRun: updated.autoRun,
    quota: updated.quota,
    usedCount,
    updatedAt: updated.updatedAt,
  });
});

router.get("/jobs", async (req, res) => {
  const taskId = toInt(req.query.taskId, null);
  const page = Math.max(1, toInt(req.query.page, 1));
  const pageSize = Math.min(100, Math.max(1, toInt(req.query.pageSize, 20)));

  const where = taskId ? { taskId } : {};
  const total = await prisma.machineReviewJob.count({ where });
  const jobs = await prisma.machineReviewJob.findMany({
    where,
    orderBy: [{ createdAt: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });

  res.json({ page, pageSize, total, items: jobs });
});

router.get("/findings", async (req, res) => {
  const taskId = toInt(req.query.taskId, null);
  const jobId = toInt(req.query.jobId, null);
  if (!taskId && !jobId) {
    return res.status(400).json({ error: "taskId or jobId is required" });
  }

  const where = jobId ? { jobId } : { taskId };
  const findings = await prisma.machineReviewFinding.findMany({
    where,
    orderBy: [{ createdAt: "desc" }],
    include: { feedbacks: true },
  });

  const items = findings.map((f) => {
    const latestFeedback = f.feedbacks.sort((a, b) => b.createdAt - a.createdAt)[0];
    return {
      id: f.id,
      jobId: f.jobId,
      taskId: f.taskId,
      source: f.source,
      category: f.category,
      term: f.term,
      variant: f.variant,
      context: f.context,
      chapter: f.chapter,
      page: f.page,
      paragraph: f.paragraph,
      offsetStart: f.offsetStart,
      offsetEnd: f.offsetEnd,
      createdAt: f.createdAt,
      feedback: latestFeedback
        ? {
            id: latestFeedback.id,
            reviewer: latestFeedback.reviewer,
            status: latestFeedback.status,
            note: latestFeedback.note,
            createdAt: latestFeedback.createdAt,
          }
        : null,
    };
  });

  res.json({ items });
});

router.post("/findings/:id/feedback", async (req, res) => {
  const findingId = Number(req.params.id);
  const userId = req.user.id;
  const { status, note } = req.body || {};

  if (!status || !["CONFIRMED", "FALSE_POSITIVE"].includes(String(status))) {
    return res.status(400).json({ error: "invalid status" });
  }

  const finding = await prisma.machineReviewFinding.findUnique({ where: { id: findingId } });
  if (!finding) return res.status(404).json({ error: "finding not found" });

  const feedback = await prisma.machineReviewFeedback.create({
    data: {
      findingId,
      reviewer: userId,
      status: String(status),
      note: note ? String(note) : null,
    },
  });

  res.json({ ok: true, feedback });
});

router.post("/run", async (req, res) => {
  const { taskId, segments, ruleVersion, model, triggeredBy } = req.body || {};
  if (!taskId || !Array.isArray(segments)) {
    return res.status(400).json({ error: "taskId and segments are required" });
  }

  const policy = await ensurePolicy();
  if (!policy.enabled) {
    return res.status(403).json({ error: "machine review disabled" });
  }
  const usedCount = await prisma.machineReviewJob.count();
  if (usedCount >= policy.quota) {
    return res.status(403).json({ error: "machine review quota exceeded" });
  }

  const task = await prisma.reviewTask.findUnique({ where: { id: Number(taskId) } });
  if (!task) return res.status(404).json({ error: "task not found" });

  const job = await prisma.machineReviewJob.create({
    data: {
      taskId: task.id,
      status: "RUNNING",
      triggeredBy: triggeredBy ? String(triggeredBy) : req.user.id,
      ruleVersion: ruleVersion ? String(ruleVersion) : null,
      model: model ? String(model) : null,
      startedAt: new Date(),
    },
  });

  try {
    const terms = await prisma.sensitiveTerm.findMany({ where: { enabled: true } });
    const compiled = terms.map((t) => ({
      term: t.term,
      category: t.category,
      regex: buildVariantRegex(t.term),
    }));

    const findings = [];
    const summary = { totalHits: 0, categories: {} };

    for (const segment of segments) {
      const text = String(segment?.text || "");
      if (!text) continue;
      const source = String(segment?.source || "TEXT").toUpperCase();
      for (const item of compiled) {
        item.regex.lastIndex = 0;
        let match = item.regex.exec(text);
        while (match) {
          const matchText = match[0];
          const context = buildContext(text, match.index, matchText.length);
          findings.push({
            jobId: job.id,
            taskId: task.id,
            source,
            category: item.category,
            term: item.term,
            variant: matchText.toLowerCase() === item.term.toLowerCase() ? null : matchText,
            context,
            chapter: segment?.chapter ? String(segment.chapter) : null,
            page: segment?.page ? String(segment.page) : null,
            paragraph: segment?.paragraph ? String(segment.paragraph) : null,
            offsetStart: match.index,
            offsetEnd: match.index + matchText.length,
          });
          summary.totalHits += 1;
          summary.categories[item.category] = (summary.categories[item.category] || 0) + 1;
          match = item.regex.exec(text);
        }
      }
    }

    if (findings.length > 0) {
      await prisma.machineReviewFinding.createMany({ data: findings });

      const signals = findings.map((f) => ({
        isbn: task.isbn,
        recordId: null,
        dimension: "SENSITIVE_TERM",
        evidence: {
          term: f.term,
          category: f.category,
          context: f.context,
          chapter: f.chapter,
          page: f.page,
          paragraph: f.paragraph,
          offsetStart: f.offsetStart,
          offsetEnd: f.offsetEnd,
        },
        source: "machine",
      }));
      await prisma.riskSignal.createMany({ data: signals });
    }

    await prisma.machineReviewJob.update({
      where: { id: job.id },
      data: {
        status: "DONE",
        finishedAt: new Date(),
        summary,
      },
    });

    const machineResult = normalizeMachineResult(summary.totalHits || 0);
    await prisma.reviewTask.update({
      where: { id: task.id },
      data: { machineResult },
    });

    res.json({ ok: true, jobId: job.id, summary, machineResult });
  } catch (error) {
    await prisma.machineReviewJob.update({
      where: { id: job.id },
      data: {
        status: "FAILED",
        finishedAt: new Date(),
        error: String(error?.message || error),
      },
    });

    await prisma.reviewTask.update({
      where: { id: task.id },
      data: { machineResult: "GRAY_2" },
    });

    res.status(500).json({ error: String(error?.message || error) });
  }
});

export default router;
