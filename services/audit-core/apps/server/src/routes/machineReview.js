import express from "express";
import { prisma } from "../services/prisma.js";
import { recordUsage } from "../services/metering.js";
import { asyncHandler } from "../utils/asyncHandler.js";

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

function buildMatrixRegex(anchor, context, slop) {
  const safeAnchor = escapeRegex(anchor);
  const safeContext = escapeRegex(context);
  const maxGap = Math.max(0, Number(slop) || 0);
  const gap = `[\\s\\S]{0,${maxGap}}`;
  return [
    new RegExp(`${safeAnchor}${gap}${safeContext}`, "gi"),
    new RegExp(`${safeContext}${gap}${safeAnchor}`, "gi"),
  ];
}

function buildMatrixPatterns(groups) {
  const patterns = [];
  for (const group of groups) {
    if (!group.enabled) continue;
    const ruleEnabled = group.rule ? group.rule.enabled !== false : true;
    if (!ruleEnabled) continue;
    if (!group.anchors?.length || !group.contexts?.length) continue;
    const slop = Number.isFinite(Number(group.rule?.slop)) ? Number(group.rule.slop) : 0;
    for (const anchor of group.anchors) {
      for (const context of group.contexts) {
        patterns.push({
          groupId: group.id,
          groupName: group.name,
          anchor: anchor.term,
          context: context.term,
          slop,
          regexes: buildMatrixRegex(anchor.term, context.term, slop),
        });
      }
    }
  }
  return patterns;
}

function safeParseJson(raw) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (_error) {
    return null;
  }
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

function buildPatternEvidence({
  pattern,
  tag,
  score,
  segmentIndex,
  segmentSource,
  highlights,
}) {
  return {
    patternId: pattern.id,
    patternName: pattern.name,
    tag,
    score,
    segmentIndex,
    segmentSource,
    highlights,
  };
}

function buildPatternFinding({
  jobId,
  taskId,
  source,
  tag,
  term,
  variant,
  evidence,
  segment,
  offsetStart,
  offsetEnd,
}) {
  return {
    ...(jobId ? { jobId } : {}),
    ...(taskId ? { taskId } : {}),
    source,
    category: tag,
    term,
    variant,
    context: JSON.stringify(evidence),
    chapter: segment?.chapter ? String(segment.chapter) : null,
    page: segment?.page ? String(segment.page) : null,
    paragraph: segment?.paragraph ? String(segment.paragraph) : null,
    offsetStart,
    offsetEnd,
  };
}

function matchTenantPatterns({ segments, tenantPatterns, jobId, taskId, baseIndex = 0 }) {
  const findings = [];
  const summary = { totalHits: 0, categories: {} };
  const signalMap = new Map();

  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    const text = String(segment?.text || "");
    if (!text) continue;
    const source = String(segment?.source || "TEXT").toUpperCase();
    const segmentIndex = baseIndex + index;
    for (const pattern of tenantPatterns) {
      const tag = pattern.tag || "未分类";
      if (pattern.type === "simple_hit") {
        const groupId = pattern.config?.termGroupId;
        const terms = groupId ? pattern.groupMap.get(groupId) || [] : [];
        for (const term of terms) {
          const positions = findOccurrences(text, term);
          for (const pos of positions) {
            const evidence = buildPatternEvidence({
              pattern,
              tag,
              score: pattern.score,
              segmentIndex,
              segmentSource: source,
              highlights: [{ term, start: pos.start, end: pos.end }],
            });
            findings.push(buildPatternFinding({
              jobId,
              taskId,
              source,
              tag,
              term,
              variant: pattern.name,
              evidence,
              segment,
              offsetStart: pos.start,
              offsetEnd: pos.end,
            }));
            summary.totalHits += 1;
            summary.categories[tag] = (summary.categories[tag] || 0) + 1;

            const agg = signalMap.get(tag) || { tag, scoreTotal: 0, count: 0, sample: evidence };
            agg.scoreTotal += Number(pattern.score) || 0;
            agg.count += 1;
            agg.sample = agg.sample || evidence;
            signalMap.set(tag, agg);
          }
        }
      }
      if (pattern.type === "near") {
        const anchorGroupId = pattern.config?.anchorGroupId;
        const contextGroupId = pattern.config?.contextGroupId;
        const distance = Number(pattern.config?.distance ?? 0);
        const anchorTerms = anchorGroupId ? pattern.groupMap.get(anchorGroupId) || [] : [];
        const contextTerms = contextGroupId ? pattern.groupMap.get(contextGroupId) || [] : [];
        for (const anchorTerm of anchorTerms) {
          const anchorHits = findOccurrences(text, anchorTerm).map((hit) => ({ ...hit, term: anchorTerm }));
          for (const contextTerm of contextTerms) {
            const contextHits = findOccurrences(text, contextTerm).map((hit) => ({ ...hit, term: contextTerm }));
            for (const anchorHit of anchorHits) {
              for (const contextHit of contextHits) {
                const gap = Math.abs(anchorHit.start - contextHit.start);
                if (gap > distance) continue;
                const evidence = buildPatternEvidence({
                  pattern,
                  tag,
                  score: pattern.score,
                  segmentIndex,
                  segmentSource: source,
                  highlights: [
                    { term: anchorHit.term, start: anchorHit.start, end: anchorHit.end },
                    { term: contextHit.term, start: contextHit.start, end: contextHit.end },
                  ],
                });
                findings.push(buildPatternFinding({
                  jobId,
                  taskId,
                  source,
                  tag,
                  term: anchorHit.term,
                  variant: contextHit.term,
                  evidence,
                  segment,
                  offsetStart: anchorHit.start,
                  offsetEnd: anchorHit.end,
                }));
                summary.totalHits += 1;
                summary.categories[tag] = (summary.categories[tag] || 0) + 1;

                const agg = signalMap.get(tag) || { tag, scoreTotal: 0, count: 0, sample: evidence };
                agg.scoreTotal += Number(pattern.score) || 0;
                agg.count += 1;
                agg.sample = agg.sample || evidence;
                signalMap.set(tag, agg);
              }
            }
          }
        }
      }
    }
  }

  return { findings, summary, signalMap };
}

async function loadTenantPatternData(tenantId, patternIds) {
  if (!tenantId) return [];
  const usePatternIds = Array.isArray(patternIds) && patternIds.length > 0;
  const patterns = await prisma.tenantPattern.findMany({
    where: {
      tenantId,
      ...(usePatternIds ? { id: { in: patternIds.map((id) => Number(id)) } } : { enabled: true }),
    },
    orderBy: { updatedAt: "desc" },
  });
  if (!patterns.length) return [];

  const groupIds = new Set();
  const parsed = patterns.map((pattern) => {
    const config = safeParseJson(pattern.configJson) || {};
    if (pattern.type === "simple_hit" && config.termGroupId) groupIds.add(config.termGroupId);
    if (pattern.type === "near") {
      if (config.anchorGroupId) groupIds.add(config.anchorGroupId);
      if (config.contextGroupId) groupIds.add(config.contextGroupId);
    }
    return { ...pattern, config };
  });

  const groups = await prisma.tenantTermGroup.findMany({
    where: { tenantId, id: { in: Array.from(groupIds) } },
    include: {
      members: {
        include: { term: true },
        where: { term: { enabled: true } },
      },
    },
  });

  const groupMap = new Map(groups.map((group) => [
    group.id,
    group.members.map((member) => member.term.text),
  ]));

  return parsed.map((pattern) => ({
    ...pattern,
    groupMap,
  }));
}

async function loadUserMatrixGroups(tenantId) {
  if (!tenantId) return [];
  return prisma.userSensitiveGroup.findMany({
    where: { tenantId, enabled: true },
    include: { anchors: true, contexts: true, rule: true },
  });
}

async function loadPlatformMatrixGroups(tenantId) {
  const assignment = tenantId
    ? await prisma.platformSensitiveAssignment.findFirst({
        where: { tenantId },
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

async function resolveMatrixRules(tenantId) {
  const userGroups = await loadUserMatrixGroups(tenantId);
  if (userGroups.length > 0) {
    return { scope: "user", version: `user-${tenantId}`, groups: userGroups };
  }
  const platform = await loadPlatformMatrixGroups(tenantId);
  if (platform.groups.length > 0) {
    return { scope: "platform", version: platform.version, groups: platform.groups };
  }
  return null;
}

function normalizeMachineResult(hitCount) {
  if (hitCount === 0) return "WHITE_0";
  return "YELLOW_1";
}

async function ensureConfig() {
  const existing = await prisma.machineReviewConfig.findFirst();
  if (existing) return existing;
  return prisma.machineReviewConfig.create({
    data: { enabled: true, autoRun: true, quota: 0, usedCount: 0 }
  });
}

router.get("/config", asyncHandler(async (req, res) => {
  const config = await ensureConfig();
  res.json(config);
}));

router.put("/config", asyncHandler(async (req, res) => {
  const config = await ensureConfig();
  const { enabled, autoRun, quota } = req.body || {};
  const updated = await prisma.machineReviewConfig.update({
    where: { id: config.id },
    data: {
      enabled: typeof enabled === "boolean" ? enabled : config.enabled,
      autoRun: typeof autoRun === "boolean" ? autoRun : config.autoRun,
      quota: Number.isFinite(Number(quota)) ? Number(quota) : config.quota,
    },
  });
  res.json(updated);
}));

router.get("/jobs", asyncHandler(async (req, res) => {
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
}));

router.get("/findings", asyncHandler(async (req, res) => {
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
}));

router.post("/findings/:id/feedback", asyncHandler(async (req, res) => {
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
}));

router.post("/test", asyncHandler(async (req, res) => {
  const { segments, patternIds } = req.body || {};
  if (!Array.isArray(segments) || segments.length === 0) {
    return res.status(400).json({ error: "segments are required" });
  }

  const tenantId = req.user?.tenantId || null;
  const tenantPatterns = await loadTenantPatternData(tenantId, patternIds);
  if (!tenantPatterns.length) {
    return res.json({ ok: true, data: { signals: [], findings: [] } });
  }

  const { findings, signalMap } = matchTenantPatterns({
    segments,
    tenantPatterns,
  });

  const signals = Array.from(signalMap.values()).map((item) => ({
    dimension: "TENANT_PATTERN",
    evidence: {
      tag: item.tag,
      scoreTotal: item.scoreTotal,
      count: item.count,
      sample: item.sample,
    },
  }));

  res.json({ ok: true, data: { signals, findings } });
}));

router.post("/run", asyncHandler(async (req, res) => {
  const { taskId, segments, ruleVersion, model, triggeredBy } = req.body || {};
  if (!taskId || !Array.isArray(segments)) {
    return res.status(400).json({ error: "taskId and segments are required" });
  }

  const task = await prisma.reviewTask.findUnique({ where: { id: Number(taskId) } });
  if (!task) return res.status(404).json({ error: "task not found" });

  const entitlement = req.user?.tenantId
    ? await prisma.tenantEntitlement.findUnique({
        where: {
          tenantId_feature: { tenantId: req.user.tenantId, feature: "MACHINE_REVIEW" },
        },
      })
    : null;

  if (entitlement) {
    if (!entitlement.enabled) {
      return res.status(403).json({ error: "machine review disabled" });
    }
    if (entitlement.quota > 0 && entitlement.usedCount >= entitlement.quota) {
      return res.status(403).json({ error: "machine review quota exceeded" });
    }
  } else {
    const config = await ensureConfig();
    if (!config.enabled) {
      return res.status(403).json({ error: "machine review disabled" });
    }
    if (config.quota > 0 && config.usedCount >= config.quota) {
      return res.status(403).json({ error: "machine review quota exceeded" });
    }
  }

  const tenantId = req.user?.tenantId || null;
  const tenantCode = String(req.user?.tenantCode || "");
  const matrixEnabled = String(process.env.FEATURE_SENSITIVE_MATRIX || "").toLowerCase() === "true";
  const requestedRuleVersion = ruleVersion ? String(ruleVersion) : null;
  let effectiveRuleVersion = requestedRuleVersion;

  const matrixRules = matrixEnabled ? await resolveMatrixRules(tenantCode) : null;
  const matrixPatterns = matrixRules ? buildMatrixPatterns(matrixRules.groups) : [];
  if (matrixRules && !effectiveRuleVersion) {
    effectiveRuleVersion = matrixRules.version;
  }

  const tenantPatterns = await loadTenantPatternData(tenantId);

  const job = await prisma.machineReviewJob.create({
    data: {
      taskId: task.id,
      status: "RUNNING",
      triggeredBy: triggeredBy ? String(triggeredBy) : req.user.id,
      ruleVersion: effectiveRuleVersion,
      model: model ? String(model) : null,
      startedAt: new Date(),
    },
  });

  try {
    const useMatrix = matrixEnabled && matrixPatterns.length > 0;
    const terms = useMatrix ? [] : await prisma.sensitiveTerm.findMany({ where: { enabled: true } });
    const compiled = useMatrix
      ? []
      : terms.map((t) => ({
          term: t.term,
          category: t.category,
          regex: buildVariantRegex(t.term),
        }));

    const findings = [];
    const summary = { totalHits: 0, categories: {} };

    for (let index = 0; index < segments.length; index += 1) {
      const segment = segments[index];
      const text = String(segment?.text || "");
      if (!text) continue;
      const source = String(segment?.source || "TEXT").toUpperCase();
      const segmentIndex = index;
      if (useMatrix) {
        for (const item of matrixPatterns) {
          for (const regex of item.regexes) {
            regex.lastIndex = 0;
            let match = regex.exec(text);
            while (match) {
              const matchText = match[0];
              const context = buildContext(text, match.index, matchText.length);
              findings.push({
                jobId: job.id,
                taskId: task.id,
                source,
                category: item.groupName,
                term: item.anchor,
                variant: item.context,
                context,
                chapter: segment?.chapter ? String(segment.chapter) : null,
                page: segment?.page ? String(segment.page) : null,
                paragraph: segment?.paragraph ? String(segment.paragraph) : null,
                offsetStart: match.index,
                offsetEnd: match.index + matchText.length,
              });
              summary.totalHits += 1;
              summary.categories[item.groupName] = (summary.categories[item.groupName] || 0) + 1;
              match = regex.exec(text);
            }
          }
        }
      } else {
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

      if (tenantPatterns.length > 0) {
        const matched = matchTenantPatterns({
          segments: [segment],
          tenantPatterns,
          jobId: job.id,
          taskId: task.id,
          baseIndex: index,
        });
        if (matched.findings.length > 0) {
          findings.push(...matched.findings);
          summary.totalHits += matched.summary.totalHits;
          Object.entries(matched.summary.categories).forEach(([tag, count]) => {
            summary.categories[tag] = (summary.categories[tag] || 0) + count;
          });
        }
      }
    }

    if (findings.length > 0) {
      await prisma.machineReviewFinding.createMany({ data: findings });

      const signals = findings.map((f) => ({
        isbn: task.isbn,
        recordId: null,
        dimension: useMatrix ? "SENSITIVE_MATRIX" : "SENSITIVE_TERM",
        evidence: {
          term: f.term,
          category: f.category,
          contextTerm: f.variant,
          context: f.context,
          chapter: f.chapter,
          page: f.page,
          paragraph: f.paragraph,
          offsetStart: f.offsetStart,
          offsetEnd: f.offsetEnd,
        },
        source: "machine",
      }));
      if (signals.length > 0) {
        await prisma.riskSignal.createMany({ data: signals });
      }
      if (tenantPatterns.length > 0) {
        const matched = matchTenantPatterns({
          segments,
          tenantPatterns,
        });
        if (matched.signalMap.size > 0) {
          const patternSignals = Array.from(matched.signalMap.values()).map((item) => ({
            isbn: task.isbn,
            recordId: null,
            dimension: "TENANT_PATTERN",
            evidence: {
              tag: item.tag,
              scoreTotal: item.scoreTotal,
              count: item.count,
              sample: item.sample,
            },
            source: "machine",
          }));
          await prisma.riskSignal.createMany({ data: patternSignals });
        }
      }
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

    let usageId = null;
    if (entitlement) {
      usageId = await recordUsage({ req, serviceName: "MACHINE_REVIEW", mode: "run" });
    } else {
      const config = await ensureConfig();
      await prisma.machineReviewConfig.update({
        where: { id: config.id },
        data: { usedCount: config.usedCount + 1 },
      });
      usageId = await recordUsage({ req, serviceName: "MACHINE_REVIEW", mode: "run" });
    }

    res.json({ ok: true, jobId: job.id, summary, machineResult, usageId });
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
}));

export default router;
