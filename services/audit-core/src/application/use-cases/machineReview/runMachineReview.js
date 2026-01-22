import { recordUsage } from "../../../server/src/services/metering.js";
import {
  computePatternsSnapshot,
  loadTenantPatternData,
  matchTenantPatterns,
} from "../../../server/src/services/machineReviewPatterns.js";
import {
  buildContext,
  buildMatrixPatterns,
  buildVariantRegex,
  normalizeMachineResult,
} from "../../../domain/machineReview/rules.js";
import { ensureConfig, resolveMatrixRules } from "./helpers.js";

export async function runMachineReview({ prisma, req }) {
  const { taskId, segments, ruleVersion, model, triggeredBy } = req.body || {};
  if (!taskId || !Array.isArray(segments)) {
    return { status: 400, error: "taskId and segments are required" };
  }

  const task = await prisma.reviewTask.findUnique({ where: { id: Number(taskId) } });
  if (!task) return { status: 404, error: "task not found" };

  const entitlement = req.user?.tenantId
    ? await prisma.tenantEntitlement.findUnique({
        where: {
          tenantId_feature: { tenantId: req.user.tenantId, feature: "MACHINE_REVIEW" },
        },
      })
    : null;

  if (entitlement) {
    if (!entitlement.enabled) {
      return { status: 403, error: "machine review disabled" };
    }
    if (entitlement.quota > 0 && entitlement.usedCount >= entitlement.quota) {
      return { status: 403, error: "machine review quota exceeded" };
    }
  } else {
    const config = await ensureConfig(prisma);
    if (!config.enabled) {
      return { status: 403, error: "machine review disabled" };
    }
    if (config.quota > 0 && config.usedCount >= config.quota) {
      return { status: 403, error: "machine review quota exceeded" };
    }
  }

  const tenantId = req.user?.tenantId || null;
  const tenantCode = String(req.user?.tenantCode || "");
  const matrixEnabled = String(process.env.FEATURE_SENSITIVE_MATRIX || "").toLowerCase() === "true";
  const requestedRuleVersion = ruleVersion ? String(ruleVersion) : null;
  let effectiveRuleVersion = requestedRuleVersion;

  const matrixRules = matrixEnabled ? await resolveMatrixRules(prisma, tenantCode) : null;
  const matrixPatterns = matrixRules ? buildMatrixPatterns(matrixRules.groups) : [];
  if (matrixRules && !effectiveRuleVersion) {
    effectiveRuleVersion = matrixRules.version;
  }

  const tenantPatterns = await loadTenantPatternData(tenantId);
  const patternSnapshot = computePatternsSnapshot(tenantPatterns);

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
      void segmentIndex;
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

    const summaryPayload = {
      ...summary,
      context: {
        patternSnapshot,
        engineVersion: "tenant-pattern-v1",
      },
    };

    await prisma.machineReviewJob.update({
      where: { id: job.id },
      data: {
        status: "DONE",
        finishedAt: new Date(),
        summary: JSON.stringify(summaryPayload),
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
      const config = await ensureConfig(prisma);
      await prisma.machineReviewConfig.update({
        where: { id: config.id },
        data: { usedCount: config.usedCount + 1 },
      });
      usageId = await recordUsage({ req, serviceName: "MACHINE_REVIEW", mode: "run" });
    }

    return { ok: true, jobId: job.id, summary: summaryPayload, machineResult, usageId };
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

    return { status: 500, error: String(error?.message || error) };
  }
}
