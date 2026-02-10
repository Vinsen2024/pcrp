import { scanMachineReview } from "../../../domain/machineReview/scanCore.js";
import { SCAN_PROVIDER } from "../../../domain/machineReview/dto.js";
import { detectListByIsbn } from "../../../domain/machineReview/detectors/detectListByIsbn.js";
import { detectEntitiesFromMetadata } from "../../../domain/machineReview/detectors/detectEntitiesFromMetadata.js";
import { detectThemesFromMetadata } from "../../../domain/machineReview/detectors/detectThemesFromMetadata.js";
import { buildNormalizationJsonFromHit } from "../../../domain/machineReview/normalizationSchema.js";
import { deriveRuleMetaFromHit } from "../../../domain/machineReview/findingRuleMeta.js";
import { computeRulesetHash } from "../../../domain/machineReview/rulesetHash.js";
import { assertFindingsRulesetHashConsistency } from "../../../domain/machineReview/assertRulesetHashConsistency.js";
import { resolvePlatformSensitiveLibrarySnapshot } from "./platformSensitiveLibrarySnapshot.js";
import { getStandardizeOptions } from "../machineReview/helpers.js";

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
      text: String(segment?.text || ""),
      chapter: segment?.chapter ? String(segment.chapter) : null,
      page: segment?.page ? String(segment.page) : null,
      paragraph: segment?.paragraph ? String(segment.paragraph) : null,
    }))
    .filter((segment) => segment.text);
}

function toFindingFromPlatformHit(hit, standardizeOptions, rulesetHash) {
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

  const ruleMeta = deriveRuleMetaFromHit(hit);
  const normalizationJson = buildNormalizationJsonFromHit(hit, standardizeOptions);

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
    dimension: String(explain.ruleName || "SENSITIVE_MATRIX"),
    term: String(hit?.termMain || ""),
    variant,
    context: JSON.stringify(evidence),
    chapter,
    page,
    paragraph,
    offsetStart: spanStart,
    offsetEnd: spanEnd,
    normalizationJson,
    ruleId: ruleMeta.ruleId,
    ruleType: ruleMeta.ruleType,
    rulesetHash,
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
      dimension: finding.dimension,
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

function normalizeAuthoritativeListType(value) {
  const raw = String(value || "").trim().toUpperCase();
  if (raw === "WHITE" || raw === "WHITELIST") return "WHITELIST";
  if (raw === "BLACK" || raw === "BLACKLIST") return "BLACKLIST";
  return raw || null;
}

function buildListSignalHits({ listHit, configVersion }) {
  if (!listHit?.matched) return [];
  const matchedGroups = Array.isArray(listHit.groups) ? listHit.groups : [];
  const listLevel = listHit.listType === "WHITE" ? "LOW" : "HIGH";
  const authoritativeListType = normalizeAuthoritativeListType(listHit.listType);
  const explainMatchedGroups = matchedGroups.map((group) => ({
    groupId: group.groupId,
    groupName: group.groupName,
    itemId: group.itemId,
    reason: group.reason ?? null,
  }));
  return matchedGroups.map((group) => ({
    type: "LIST_SIGNAL",
    level: listLevel,
    dimension: "LIST",
    field: "isbn",
    termMain: listHit.isbn,
    termCompanions: [],
    snippet: `名单命中：${group.groupName}`,
    location: {
      source: "METADATA",
      field: "isbn",
      chapter: null,
      page: null,
      paragraph: null,
      segmentIndex: -1,
    },
    explain: {
      ruleId: `LIST_GROUP_${group.groupId}`,
      ruleName: group.groupName,
      ruleType: "LIST",
      listType: authoritativeListType,
      authoritativeRule: true,
      source: "METADATA",
      decisionSemantic: authoritativeListType === "BLACKLIST" ? "DENY" : authoritativeListType === "WHITELIST" ? "EXEMPT" : null,
      matchKey: listHit.isbn,
      matchedGroups: explainMatchedGroups,
      configVersion: configVersion ?? null,
    },
  }));
}

function hitPriority(hit) {
  const type = String(hit?.type || "").toUpperCase();
  if (type === "LIST_SIGNAL") return 0;
  if (type === "ENTITY" || type === "THEME") return 1;
  return 2;
}

function sortHitsWithPriority(hits) {
  return (Array.isArray(hits) ? hits : [])
    .map((hit, index) => ({ hit, index, priority: hitPriority(hit) }))
    .sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return a.index - b.index;
    })
    .map((item) => item.hit);
}

function recomputeSummary(scanResult) {
  const meta = scanResult?.jobSummary?.meta ?? null;
  const nextSummary = {
    totalHits: 0,
    byType: {},
    byLevel: {},
    meta,
  };
  const hits = Array.isArray(scanResult?.hits) ? scanResult.hits : [];
  hits.forEach((hit) => {
    const type = hit?.type;
    const level = hit?.level;
    if (!type) return;
    nextSummary.totalHits += 1;
    nextSummary.byType[type] = (nextSummary.byType[type] || 0) + 1;
    if (level) {
      nextSummary.byLevel[level] = (nextSummary.byLevel[level] || 0) + 1;
    }
  });
  scanResult.jobSummary = nextSummary;
}

async function loadTaskBook(deps, task) {
  if (!task) return null;
  if (task.bookId != null) {
    const byId = await deps.bookRepo.findBookById({ id: task.bookId });
    if (byId) return byId;
  }
  return deps.bookRepo.findBookByIsbn({ isbn: task.isbn });
}

function buildStructuredMetadata(book) {
  if (!book) {
    return {
      title: "",
      subtitle: "",
      contributors: [],
      publisher: "",
      series: "",
      themes: [],
    };
  }
  const author = String(book.author || "").trim();
  return {
    title: String(book.title || ""),
    subtitle: "",
    contributors: author ? [{ role: "AUTHOR", name: author }] : [],
    publisher: String(book.publisher || ""),
    series: "",
    themes: [],
  };
}

function buildMetadataHits({ metadata, snapshot }) {
  const entityHits = detectEntitiesFromMetadata({ metadata, snapshot });
  const themeHits = detectThemesFromMetadata({ metadata, snapshot });
  return [...entityHits, ...themeHits];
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

export async function runPlatformMachineReview({ deps, req }) {
  const { taskId, segments, triggeredBy } = req.body || {};
  const normalizedSegments = normalizeSegments(segments);
  if (!taskId || normalizedSegments.length === 0) {
    return { status: 400, body: { error: "taskId and segments are required" } };
  }

  const standardizeOptions = await getStandardizeOptions(deps);

  const task = await deps.taskRepo.findTaskById({ id: toInt(taskId, null) });
  if (!task) return { status: 404, body: { error: "task not found" } };

  const tenantCode = String(req.user?.tenantCode || "");
  const { groups, activeVersion } = await loadPlatformMatrixGroups(deps, tenantCode);
  const librarySnapshot = await resolvePlatformSensitiveLibrarySnapshot(deps);
  const hasMatrix = groups.length > 0 && activeVersion;
  const hasLibrary = Boolean(librarySnapshot?.configVersion);
  if (!hasMatrix && !hasLibrary) {
    return { status: 200, body: { ok: true, jobId: null, totalHits: 0, findingsCount: 0, charged: false } };
  }

  const effectiveAt = new Date();
  const rulesetHash = computeRulesetHash({
    sensitiveSnapshot: librarySnapshot,
    matrixRules: hasMatrix ? { scope: "platform", version: activeVersion?.ruleVersion || null, groups } : null,
  });

  const job = await deps.machineReviewJobRepo.create({
    data: {
      taskId: task.id,
      status: "RUNNING",
      triggeredBy: triggeredBy ? String(triggeredBy) : req.user.id,
      ruleVersion: librarySnapshot.configVersion || activeVersion?.ruleVersion || null,
      model: "PLATFORM_RISK_FACTORS",
      startedAt: new Date(),
      effectiveAt,
      rulesetHash,
    },
  });

  const rulesSnapshot = {
    configVersion: librarySnapshot.configVersion || (activeVersion ? activeVersion.ruleVersion : null),
    matrixGroups: groups,
    terms: librarySnapshot.terms,
    cooccurrences: librarySnapshot.cooccurrences,
    meta: {
      origin: "PLATFORM",
      publishedAt: librarySnapshot.publishedAt || activeVersion?.publishedAt || null,
      distributedAt: activeVersion?.distributedAt || null,
      libraryVersion: librarySnapshot.configVersion || null,
      matrixVersion: activeVersion?.ruleVersion || null,
    },
  };

  const scanResult = scanMachineReview({
    tenantId: tenantCode,
    provider: SCAN_PROVIDER.PLATFORM,
    segments: normalizedSegments,
    rulesSnapshot,
    options: { mode: "matrix", enablePunctGapFold: standardizeOptions.enablePunctGapFold === true },
  });
  const book = await loadTaskBook(deps, task);
  const metadata = buildStructuredMetadata(book);
  const listHit = detectListByIsbn(task.isbn, librarySnapshot.lists);
  const listSignals = buildListSignalHits({ listHit, configVersion: librarySnapshot.configVersion });
  const metadataHits = buildMetadataHits({ metadata, snapshot: librarySnapshot });
  scanResult.hits = sortHitsWithPriority([...listSignals, ...metadataHits, ...scanResult.hits]);
  recomputeSummary(scanResult);

  const findings = scanResult.hits
    .map((hit) => toFindingFromPlatformHit(hit, standardizeOptions, rulesetHash))
    .filter((f) => f.term);
  const signals = buildSignals({ findings, isbn: task.isbn });

  if (findings.length > 0) {
    assertFindingsRulesetHashConsistency({
      job,
      findings: findings.map((finding) => ({ ...finding, taskId: task.id })),
    });
    await deps.machineReviewFindingRepo.createMany({
      data: findings.map((finding) => ({
        ...finding,
        jobId: job.id,
        taskId: task.id,
      })),
    });
  }

  if (signals.length > 0) {
    await deps.riskSignalRepo.createManySignals({ data: signals });
  }

  await deps.machineReviewJobRepo.update({
    where: { id: job.id },
    data: {
      status: "DONE",
      finishedAt: new Date(),
      summary: JSON.stringify({
        totalHits: findings.length,
        categories: findings.reduce((acc, finding) => {
          const key = finding.dimension || "UNKNOWN";
          acc[key] = (acc[key] || 0) + 1;
          return acc;
        }, {}),
        context: {
          origin: "PLATFORM",
          ruleVersion: rulesSnapshot.configVersion,
          publishedAt: rulesSnapshot.meta?.publishedAt,
          distributedAt: rulesSnapshot.meta?.distributedAt,
          libraryVersion: rulesSnapshot.meta?.libraryVersion,
          matrixVersion: rulesSnapshot.meta?.matrixVersion,
        },
      }),
    },
  });

  const billingKey = `run:${task.id}`;
  const windowStart = new Date(Date.now() - BILLING_WINDOW_MS);
  const existingUsage = await deps.usageLogRepo.findFirst({
    where: {
      tenantId: tenantCode,
      serviceName: "PLATFORM_MACHINE_REVIEW",
      mode: billingKey,
      createdAt: { gte: windowStart },
    },
  });
  const charged = !existingUsage;
  if (charged) {
    await deps.meteringService.recordUsage({ req, serviceName: "PLATFORM_MACHINE_REVIEW", mode: billingKey });
  }

  return {
    status: 200,
    body: {
      ok: true,
      jobId: job.id,
      totalHits: findings.length,
      findingsCount: findings.length,
      charged,
    },
  };
}
