import {
  computePatternsSnapshot,
  loadTenantPatternData,
  matchTenantPatterns,
  normalizeMachineResult,
} from "../../../domain/machineReview/rules.js";
import { scanMachineReview as scanCore } from "../../../domain/machineReview/scanCore.js";
import { SCAN_PROVIDER } from "../../../domain/machineReview/dto.js";
import { ensureConfig, resolveMatrixRules } from "./helpers.js";

function toFindingFromHit({ hit, jobId, taskId, useMatrix }) {
  const spanStart = Number.isFinite(Number(hit?.span?.start)) ? Number(hit.span.start) : null;
  const spanEnd = Number.isFinite(Number(hit?.span?.end)) ? Number(hit.span.end) : null;
  const explain = hit?.explain;
  const snippet = typeof hit?.snippet === "string" ? hit.snippet : null;
  const source = String(hit?.location?.source || "TEXT").toUpperCase();
  const field = hit?.field == null || hit.field === "" ? null : String(hit.field);
  const chapter = hit?.location?.chapter != null ? String(hit.location.chapter) : null;
  const page = hit?.location?.page != null ? String(hit.location.page) : null;
  const paragraph = hit?.location?.paragraph != null ? String(hit.location.paragraph) : null;

  let context = snippet;
  if (useMatrix && explain) {
    const evidence = {
      ruleId: explain.ruleId ?? null,
      ruleName: explain.ruleName ?? null,
      slop: explain.slop ?? null,
      highlights: explain.highlights ?? null,
      segmentIndex: explain.segmentIndex ?? null,
      evidence: explain.evidence ?? null,
    };
    context = JSON.stringify(evidence);
  }

  const companions = Array.isArray(hit?.termCompanions) ? hit.termCompanions : [];
  const variant = companions.length > 0 ? String(companions[0]) : null;
  const categoryFromExplain = useMatrix
    ? hit?.explain?.ruleName
    : hit?.explain?.evidence?.category;

  return {
    jobId,
    taskId,
    source,
    field,
    category: String(categoryFromExplain || "SENSITIVE"),
    term: String(hit?.termMain || ""),
    variant,
    context,
    chapter,
    page,
    paragraph,
    offsetStart: spanStart,
    offsetEnd: spanEnd,
  };
}

function buildCategorySummary(findings) {
  const categories = {};
  findings.forEach((finding) => {
    const category = String(finding.category || "UNKNOWN");
    categories[category] = (categories[category] || 0) + 1;
  });
  return categories;
}

export async function scanMachineReview({ deps, req }) {
  const { taskId, segments, ruleVersion, model, triggeredBy } = req.body || {};
  if (!taskId || !Array.isArray(segments)) {
    return { status: 400, body: { error: "taskId and segments are required" } };
  }

  const task = await deps.taskRepo.findTaskById({ id: Number(taskId) });
  if (!task) return { status: 404, body: { error: "task not found" } };

  const entitlement = req.user?.tenantId
    ? await deps.tenantEntitlementRepo.findByTenantAndFeature({
        tenantId: req.user.tenantId,
        feature: "MACHINE_REVIEW",
      })
    : null;

  if (entitlement) {
    if (!entitlement.enabled) {
      return { status: 403, body: { error: "machine review disabled" } };
    }
    if (entitlement.quota > 0 && entitlement.usedCount >= entitlement.quota) {
      return { status: 403, body: { error: "machine review quota exceeded" } };
    }
  } else {
    const config = await ensureConfig(deps);
    if (!config.enabled) {
      return { status: 403, body: { error: "machine review disabled" } };
    }
    if (config.quota > 0 && config.usedCount >= config.quota) {
      return { status: 403, body: { error: "machine review quota exceeded" } };
    }
  }

  const tenantId = req.user?.tenantId || null;
  const tenantCode = String(req.user?.tenantCode || "");
  const dryRun = String(req.query?.dryRun || "").toLowerCase() === "true";
  const includeLegacy = String(req.query?.includeLegacy || "") === "1";
  const matrixEnabled = String(process.env.FEATURE_SENSITIVE_MATRIX || "").toLowerCase() === "true";
  const requestedRuleVersion = ruleVersion ? String(ruleVersion) : null;
  let effectiveRuleVersion = requestedRuleVersion;

  const matrixRules = matrixEnabled ? await resolveMatrixRules(deps, tenantCode) : null;
  const matrixGroups = matrixRules?.groups || [];
  if (matrixRules && !effectiveRuleVersion) {
    effectiveRuleVersion = matrixRules.version;
  }

  const tenantPatterns = await loadTenantPatternData(tenantId);
  const patternSnapshot = computePatternsSnapshot(tenantPatterns);

  const job = dryRun
    ? null
    : await deps.machineReviewJobWriteRepo.createJob({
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
    const useMatrix = matrixEnabled && matrixGroups.length > 0;
    const terms = useMatrix ? [] : await deps.sensitiveTermRepo.listEnabledTerms();

    const rulesSnapshot = {
      configVersion: effectiveRuleVersion,
      matrixGroups,
      terms,
      meta: {
        mode: useMatrix ? "matrix" : "terms",
        matrixScope: matrixRules?.scope || null,
      },
    };

    const scanResult = scanCore({
      tenantId,
      provider: SCAN_PROVIDER.LOCAL,
      segments,
      rulesSnapshot,
      options: { mode: useMatrix ? "matrix" : "terms" },
    });

    const findings = job
      ? scanResult.hits
          .map((hit) => toFindingFromHit({ hit, jobId: job.id, taskId: task.id, useMatrix }))
          .filter((finding) => finding.term)
      : [];

    const summary = {
      totalHits: scanResult.hits.length,
      categories: job ? buildCategorySummary(findings) : {},
    };

    if (job) {
      for (let index = 0; index < segments.length; index += 1) {
        const segment = segments[index];
        if (tenantPatterns.length === 0) continue;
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

    if (job && findings.length > 0) {
      await deps.machineReviewFindingWriteRepo.createManyFindings({ data: findings });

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
        await deps.riskSignalRepo.createManySignals({ data: signals });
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
          await deps.riskSignalRepo.createManySignals({ data: patternSignals });
        }
      }
    }

    const summaryPayload = {
      ...summary,
      context: {
        patternSnapshot,
        engineVersion: "tenant-pattern-v1",
        dryRun,
      },
    };

    if (job) {
      await deps.machineReviewJobWriteRepo.updateJob({
        id: job.id,
        data: {
          status: "DONE",
          finishedAt: new Date(),
          summary: JSON.stringify(summaryPayload),
        },
      });
    }

    const machineResult = normalizeMachineResult(summary.totalHits || 0);
    if (job) {
      await deps.taskRepo.updateTask({
        id: task.id,
        data: { machineResult },
      });
    }

    let usageId = null;
    if (job) {
      if (entitlement) {
        usageId = await deps.meteringService.recordUsage({
          req,
          serviceName: "MACHINE_REVIEW",
          mode: "run",
        });
      } else {
        const config = await ensureConfig(deps);
        await deps.machineReviewConfigRepo.updateById({
          id: config.id,
          data: { usedCount: config.usedCount + 1 },
        });
        usageId = await deps.meteringService.recordUsage({
          req,
          serviceName: "MACHINE_REVIEW",
          mode: "run",
        });
      }
    }

    const body = {
      ok: true,
      jobId: job?.id ?? null,
      taskId: task.id,
      provider: scanResult.provider,
      configVersion: scanResult.configVersion,
      scanResult,
    };
    if (includeLegacy) {
      body.meta = {
        usageId,
        dryRun,
        legacy: {
          summary: summaryPayload,
          machineResult,
        },
      };
    }

    return { status: 200, body };
  } catch (error) {
    if (job) {
      await deps.machineReviewJobWriteRepo.updateJob({
        id: job.id,
        data: {
          status: "FAILED",
          finishedAt: new Date(),
          error: String(error?.message || error),
        },
      });

      await deps.taskRepo.updateTask({
        id: task.id,
        data: { machineResult: "GRAY_2" },
      });
    }

    return { status: 500, body: { error: String(error?.message || error) } };
  }
}
