import express from "express";
import { prisma } from "../services/prisma.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { requireEntitlement } from "../middleware/feature.js";
import { requireRoleAny } from "../middleware/auth.js";
import { recordUsage } from "../services/metering.js";

const router = express.Router();

const DEFAULT_CONFIG = {
  enabled: true,
  defaultSlop: 0,
  publishedOnly: true,
};

let platformConfig = { ...DEFAULT_CONFIG };

function toInt(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeSegments(segments) {
  if (!Array.isArray(segments)) return [];
  return segments
    .map((segment) => ({
      source: String(segment?.source || "TEXT").toUpperCase(),
      text: String(segment?.text || ""),
      chapter: segment?.chapter ? String(segment.chapter) : null,
      page: segment?.page ? String(segment.page) : null,
      paragraph: segment?.paragraph ? String(segment.paragraph) : null,
    }))
    .filter((segment) => segment.text);
}

function findOccurrences(text, term) {
  const hits = [];
  if (!term) return hits;
  const lowerText = text.toLowerCase();
  const lowerTerm = term.toLowerCase();
  let idx = lowerText.indexOf(lowerTerm);
  while (idx !== -1) {
    hits.push({ start: idx, end: idx + term.length });
    idx = lowerText.indexOf(lowerTerm, idx + 1);
  }
  return hits;
}

function buildMatrixFindings({ groups, segments }) {
  const findings = [];
  const summary = { totalHits: 0, categories: {} };

  segments.forEach((segment, segmentIndex) => {
    const text = segment.text;
    if (!text) return;

    groups.forEach((group) => {
      if (!group.enabled) return;
      const ruleEnabled = group.rule ? group.rule.enabled !== false : true;
      if (!ruleEnabled) return;
      if (!group.anchors?.length || !group.contexts?.length) return;
      const slop = Number.isFinite(Number(group.rule?.slop)) ? Number(group.rule.slop) : 0;

      group.anchors.forEach((anchor) => {
        const anchorTerm = String(anchor.term || "").trim();
        if (!anchorTerm) return;
        const anchorHits = findOccurrences(text, anchorTerm).map((hit) => ({
          ...hit,
          term: anchorTerm,
        }));

        group.contexts.forEach((context) => {
          const contextTerm = String(context.term || "").trim();
          if (!contextTerm) return;
          const contextHits = findOccurrences(text, contextTerm).map((hit) => ({
            ...hit,
            term: contextTerm,
          }));

          anchorHits.forEach((anchorHit) => {
            contextHits.forEach((contextHit) => {
              const gap = Math.abs(anchorHit.start - contextHit.start);
              if (gap > slop) return;
              const offsetStart = Math.min(anchorHit.start, contextHit.start);
              const offsetEnd = Math.max(anchorHit.end, contextHit.end);
              const evidence = {
                origin: "PLATFORM",
                ruleId: group.id,
                ruleName: group.name,
                score: null,
                slop,
                segmentIndex,
                segmentSource: segment.source,
                highlights: [
                  { term: anchorHit.term, start: anchorHit.start, end: anchorHit.end },
                  { term: contextHit.term, start: contextHit.start, end: contextHit.end },
                ],
              };

              findings.push({
                source: segment.source,
                category: group.name,
                term: anchorHit.term,
                variant: contextHit.term,
                context: JSON.stringify(evidence),
                chapter: segment.chapter,
                page: segment.page,
                paragraph: segment.paragraph,
                offsetStart,
                offsetEnd,
              });

              summary.totalHits += 1;
              summary.categories[group.name] = (summary.categories[group.name] || 0) + 1;
            });
          });
        });
      });
    });
  });

  return { findings, summary };
}

function buildSignals({ findings, isbn }) {
  return findings.map((finding) => ({
    isbn,
    recordId: null,
    dimension: "SENSITIVE_MATRIX",
    evidence: {
      origin: "PLATFORM",
      term: finding.term,
      category: finding.category,
      ruleName: finding.category,
      contextTerm: finding.variant,
      context: finding.context,
      chapter: finding.chapter,
      page: finding.page,
      paragraph: finding.paragraph,
      offsetStart: finding.offsetStart,
      offsetEnd: finding.offsetEnd,
    },
    source: "machine",
  }));
}

async function loadPlatformMatrixGroups(tenantCode) {
  const assignment = tenantCode
    ? await prisma.platformSensitiveAssignment.findFirst({
        where: { tenantId: tenantCode },
        include: { publish: true },
      })
    : null;
  const publish = assignment?.publish
    || await prisma.platformSensitivePublish.findFirst({ where: { active: true } });
  if (!publish) return { groups: [], version: null };

  const groups = await prisma.platformSensitiveGroup.findMany({
    where: { enabled: true },
    include: { anchors: true, contexts: true, rule: true },
  });
  return { groups, version: publish.version };
}

router.get("/config", requireRoleAny(["ADMIN", "OPS"]), async (_req, res) => {
  const activePublish = await prisma.platformSensitivePublish.findFirst({
    where: { active: true },
  });
  const lastAssignment = await prisma.platformSensitiveAssignment.findFirst({
    orderBy: [{ createdAt: "desc" }],
  });
  res.json({
    ...platformConfig,
    featureName: "PLATFORM_MACHINE_REVIEW",
    activeVersion: activePublish?.version ?? null,
    lastPublishedAt: activePublish?.publishedAt ?? activePublish?.createdAt ?? null,
    lastDistributedAt: lastAssignment?.createdAt ?? null,
  });
});

router.put("/config", requireRoleAny(["ADMIN", "OPS"]), async (req, res) => {
  const { enabled, defaultSlop, publishedOnly } = req.body || {};
  platformConfig = {
    ...platformConfig,
    enabled: typeof enabled === "boolean" ? enabled : platformConfig.enabled,
    defaultSlop: Number.isFinite(Number(defaultSlop))
      ? Number(defaultSlop)
      : platformConfig.defaultSlop,
    publishedOnly: typeof publishedOnly === "boolean" ? publishedOnly : platformConfig.publishedOnly,
  };
  const activePublish = await prisma.platformSensitivePublish.findFirst({
    where: { active: true },
  });
  const lastAssignment = await prisma.platformSensitiveAssignment.findFirst({
    orderBy: [{ createdAt: "desc" }],
  });
  res.json({
    ...platformConfig,
    featureName: "PLATFORM_MACHINE_REVIEW",
    activeVersion: activePublish?.version ?? null,
    lastPublishedAt: activePublish?.publishedAt ?? activePublish?.createdAt ?? null,
    lastDistributedAt: lastAssignment?.createdAt ?? null,
  });
});

router.post("/test", requireEntitlement("PLATFORM_MACHINE_REVIEW"), asyncHandler(async (req, res) => {
  const { segments } = req.body || {};
  const normalizedSegments = normalizeSegments(segments);
  if (normalizedSegments.length === 0) {
    return res.status(400).json({ error: "segments are required" });
  }

  const tenantCode = String(req.user?.tenantCode || "");
  const { groups } = await loadPlatformMatrixGroups(tenantCode);
  if (!groups.length) {
    return res.json({ ok: true, data: { signals: [], findings: [] } });
  }

  const { findings } = buildMatrixFindings({ groups, segments: normalizedSegments });
  const signals = buildSignals({ findings, isbn: "" });

  res.json({ ok: true, data: { findings, signals } });
}));

router.post("/run", requireEntitlement("PLATFORM_MACHINE_REVIEW"), asyncHandler(async (req, res) => {
  const { taskId, segments, triggeredBy } = req.body || {};
  const normalizedSegments = normalizeSegments(segments);
  if (!taskId || normalizedSegments.length === 0) {
    return res.status(400).json({ error: "taskId and segments are required" });
  }

  const task = await prisma.reviewTask.findUnique({ where: { id: toInt(taskId, null) } });
  if (!task) return res.status(404).json({ error: "task not found" });

  const tenantCode = String(req.user?.tenantCode || "");
  const { groups, version } = await loadPlatformMatrixGroups(tenantCode);
  if (!groups.length) {
    return res.json({ ok: true, jobId: null, totalHits: 0, findingsCount: 0 });
  }

  const job = await prisma.machineReviewJob.create({
    data: {
      taskId: task.id,
      status: "RUNNING",
      triggeredBy: triggeredBy ? String(triggeredBy) : req.user.id,
      ruleVersion: version ? `platform-${version}` : "platform-matrix",
      model: "PLATFORM_MATRIX",
      startedAt: new Date(),
    },
  });

  const { findings, summary } = buildMatrixFindings({ groups, segments: normalizedSegments });
  const signals = buildSignals({ findings, isbn: task.isbn });

  if (findings.length > 0) {
    await prisma.machineReviewFinding.createMany({
      data: findings.map((finding) => ({
        ...finding,
        jobId: job.id,
        taskId: task.id,
      })),
    });
  }

  if (signals.length > 0) {
    await prisma.riskSignal.createMany({ data: signals });
  }

  await prisma.machineReviewJob.update({
    where: { id: job.id },
    data: {
      status: "DONE",
      finishedAt: new Date(),
      summary: JSON.stringify({
        ...summary,
        context: {
          origin: "PLATFORM",
          version,
        },
      }),
    },
  });

  await recordUsage({ req, serviceName: "PLATFORM_MACHINE_REVIEW", mode: "run" });

  res.json({
    ok: true,
    jobId: job.id,
    totalHits: summary.totalHits,
    findingsCount: findings.length,
  });
}));

export default router;
