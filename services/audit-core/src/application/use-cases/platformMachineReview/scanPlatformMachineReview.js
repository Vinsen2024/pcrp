import { scanMachineReview as scanCore } from "../../../domain/machineReview/scanCore.js";
import { SCAN_PROVIDER } from "../../../domain/machineReview/dto.js";

const BILLING_WINDOW_MS = 60 * 1000;

function toInt(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeSegments(segments) {
  if (!Array.isArray(segments)) return [];
  return segments
    .map((segment) => ({
      source: String(segment?.source || "TEXT").toUpperCase(),
      field: segment?.field == null || segment.field === "" ? null : String(segment.field),
      text: String(segment?.text || ""),
      chapter: segment?.chapter ? String(segment.chapter) : null,
      page: segment?.page ? String(segment.page) : null,
      paragraph: segment?.paragraph ? String(segment.paragraph) : null,
    }))
    .filter((segment) => segment.text);
}

function toFindingFromPlatformHit(hit) {
  const spanStart = Number.isFinite(Number(hit?.span?.start)) ? Number(hit.span.start) : null;
  const spanEnd = Number.isFinite(Number(hit?.span?.end)) ? Number(hit.span.end) : null;
  const companions = Array.isArray(hit?.termCompanions) ? hit.termCompanions : [];
  const variant = companions.length > 0 ? String(companions[0]) : null;
  const explain = hit?.explain || {};
  const source = String(hit?.location?.source || "TEXT").toUpperCase();
  const field = hit?.field == null || hit.field === "" ? null : String(hit.field);
  const chapter = hit?.location?.chapter != null ? String(hit.location.chapter) : null;
  const page = hit?.location?.page != null ? String(hit.location.page) : null;
  const paragraph = hit?.location?.paragraph != null ? String(hit.location.paragraph) : null;

  const evidence = {
    origin: "PLATFORM",
    ruleId: explain.ruleId ?? null,
    ruleName: explain.ruleName ?? null,
    score: null,
    slop: explain.slop ?? null,
    segmentIndex: explain.segmentIndex ?? null,
    segmentSource: source,
    highlights: explain.highlights ?? null,
  };

  return {
    source,
    field,
    category: String(explain.ruleName || "SENSITIVE_MATRIX"),
    term: String(hit?.termMain || ""),
    variant,
    context: JSON.stringify(evidence),
    chapter,
    page,
    paragraph,
    offsetStart: spanStart,
    offsetEnd: spanEnd,
  };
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

async function resolveActiveVersion(deps, tenantCode) {
  const assignment = tenantCode
    ? await deps.platformMatrixRepo.findAssignmentWithPublish({ tenantId: tenantCode })
    : null;
  const publish = assignment?.publish || await deps.platformMatrixRepo.findActivePublish();
  if (!publish) return null;

  return {
    publishId: publish.id,
    version: publish.version,
    ruleVersion: `platform-${publish.version}`,
    publishedAt: publish.publishedAt ?? publish.createdAt,
    distributedAt: assignment?.createdAt ?? null,
  };
}

async function loadPlatformMatrixGroups(deps, tenantCode) {
  const activeVersion = await resolveActiveVersion(deps, tenantCode);
  if (!activeVersion) return { groups: [], activeVersion: null };

  const groups = await deps.platformMatrixRepo.listEnabledGroupsWithAnchorsContextsRules();
  return { groups, activeVersion };
}

function buildEmptyPlatformScanResult({ tenantCode, segments }) {
  return scanCore({
    tenantId: tenantCode,
    provider: SCAN_PROVIDER.PLATFORM,
    segments,
    rulesSnapshot: {
      configVersion: null,
      matrixGroups: [],
      terms: [],
      meta: {
        origin: "PLATFORM",
        publishedAt: null,
        distributedAt: null,
      },
    },
    options: { mode: "matrix" },
  });
}

export async function scanPlatformMachineReview({ deps, req }) {
  const { taskId, segments, triggeredBy } = req.body || {};
  const normalizedSegments = normalizeSegments(segments);
  if (!taskId || normalizedSegments.length === 0) {
    return { status: 400, body: { error: "taskId and segments are required" } };
  }

  const task = await deps.taskRepo.findTaskById({ id: toInt(taskId, null) });
  if (!task) return { status: 404, body: { error: "task not found" } };

  const dryRun = String(req.query?.dryRun || "").toLowerCase() === "true";
  const includeLegacy = String(req.query?.includeLegacy || "") === "1";
  const tenantCode = String(req.user?.tenantCode || "");
  const { groups, activeVersion } = await loadPlatformMatrixGroups(deps, tenantCode);
  if (!groups.length || !activeVersion) {
    const scanResult = buildEmptyPlatformScanResult({ tenantCode, segments: normalizedSegments });
    const body = {
      ok: true,
      jobId: null,
      taskId: task.id,
      provider: scanResult.provider,
      configVersion: scanResult.configVersion,
      scanResult,
    };
    if (includeLegacy) {
      body.meta = {
        charged: false,
        dryRun,
        legacy: {
          totalHits: 0,
          findingsCount: 0,
        },
      };
    }
    return { status: 200, body };
  }

  const job = dryRun
    ? null
    : await deps.machineReviewJobRepo.create({
        data: {
          taskId: task.id,
          status: "RUNNING",
          triggeredBy: triggeredBy ? String(triggeredBy) : req.user.id,
          ruleVersion: activeVersion.ruleVersion,
          model: "PLATFORM_MATRIX",
          startedAt: new Date(),
        },
      });

  const rulesSnapshot = {
    configVersion: activeVersion.ruleVersion,
    matrixGroups: groups,
    terms: [],
    meta: {
      origin: "PLATFORM",
      publishedAt: activeVersion.publishedAt,
      distributedAt: activeVersion.distributedAt,
      dryRun,
    },
  };

  const scanResult = scanCore({
    tenantId: tenantCode,
    provider: SCAN_PROVIDER.PLATFORM,
    segments: normalizedSegments,
    rulesSnapshot,
    options: { mode: "matrix" },
  });

  const findings = job
    ? scanResult.hits.map((hit) => toFindingFromPlatformHit(hit)).filter((f) => f.term)
    : [];
  const signals = job ? buildSignals({ findings, isbn: task.isbn }) : [];

  if (job && findings.length > 0) {
    await deps.machineReviewFindingRepo.createMany({
      data: findings.map((finding) => ({
        ...finding,
        jobId: job.id,
        taskId: task.id,
      })),
    });
  }

  if (job && signals.length > 0) {
    await deps.riskSignalRepo.createManySignals({ data: signals });
  }

  const legacyTotals = {
    totalHits: scanResult.hits.length,
    findingsCount: scanResult.hits.length,
  };

  if (job) {
    await deps.machineReviewJobRepo.update({
      where: { id: job.id },
      data: {
        status: "DONE",
        finishedAt: new Date(),
        summary: JSON.stringify({
          totalHits: legacyTotals.totalHits,
          categories: findings.reduce((acc, finding) => {
            const key = finding.category || "UNKNOWN";
            acc[key] = (acc[key] || 0) + 1;
            return acc;
          }, {}),
          context: {
            origin: "PLATFORM",
            ruleVersion: activeVersion.ruleVersion,
            publishedAt: activeVersion.publishedAt,
            distributedAt: activeVersion.distributedAt,
            dryRun,
          },
        }),
      },
    });
  }

  const billingKey = `run:${task.id}`;
  const windowStart = new Date(Date.now() - BILLING_WINDOW_MS);
  const existingUsage = job
    ? await deps.usageLogRepo.findFirst({
        where: {
          tenantId: tenantCode,
          serviceName: "PLATFORM_MACHINE_REVIEW",
          mode: billingKey,
          createdAt: { gte: windowStart },
        },
      })
    : null;
  const charged = job ? !existingUsage : false;
  if (charged) {
    await deps.meteringService.recordUsage({ req, serviceName: "PLATFORM_MACHINE_REVIEW", mode: billingKey });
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
      charged,
      dryRun,
      legacy: legacyTotals,
    };
  }

  return { status: 200, body };
}
