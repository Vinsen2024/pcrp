import crypto from "crypto";
import {
  createIdempotencyKey,
  hashNormalizedSegments,
  normalizeFieldName,
  scanMachineReview as scanCore,
  stableStringify,
} from "../../../domain/machineReview/scanCore.js";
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
import { standardizeSegments, standardizeText } from "../../../domain/text/standardizeText.js";

const BILLING_WINDOW_MS = 60 * 1000;
const IDEMPOTENCY_WINDOW_MS = 10 * 60 * 1000;

function parseLimit(value, fallback) {
  const parsed = Number.parseInt(value || "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const MAX_SEGMENTS = parseLimit(process.env.MR_MAX_SEGMENTS, 100);
const MAX_SEGMENT_TEXT_LEN = parseLimit(process.env.MR_MAX_SEGMENT_TEXT_LEN, 10000);
const MAX_TOTAL_TEXT_LEN = parseLimit(process.env.MR_MAX_TOTAL_TEXT_LEN, 50000);

function buildError(code, message, details = {}) {
  return {
    status: 400,
    body: {
      error: {
        code,
        message,
        details,
      },
    },
  };
}

function toInt(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeSegmentsForIdempotency(segments) {
  return (Array.isArray(segments) ? segments : []).map((segment) => ({
    field: normalizeFieldName(segment?.field),
    source: String(segment?.source || "TEXT").toUpperCase(),
    text: String(segment?.text || ""),
    chapter: segment?.chapter == null ? null : String(segment.chapter),
    page: segment?.page == null ? null : String(segment.page),
    paragraph: segment?.paragraph == null ? null : String(segment.paragraph),
  }));
}

function computeTextStats(segments) {
  let totalTextLen = 0;
  for (let index = 0; index < segments.length; index += 1) {
    const textLen = segments[index].text.length;
    totalTextLen += textLen;
    if (textLen > MAX_SEGMENT_TEXT_LEN) {
      return {
        error: buildError("SEGMENT_TEXT_TOO_LONG", "segment text exceeds max length", {
          index,
          textLen,
          maxLen: MAX_SEGMENT_TEXT_LEN,
        }),
      };
    }
  }
  if (totalTextLen > MAX_TOTAL_TEXT_LEN) {
    return {
      error: buildError("TOTAL_TEXT_TOO_LONG", "total text exceeds max length", {
        totalTextLen,
        maxLen: MAX_TOTAL_TEXT_LEN,
      }),
    };
  }
  return { totalTextLen };
}

function validateSegments(rawSegments) {
  if (!Array.isArray(rawSegments)) {
    return buildError("SEGMENTS_INVALID", "segments must be an array");
  }
  if (rawSegments.length > MAX_SEGMENTS) {
    return buildError("SEGMENTS_TOO_MANY", "segments exceeds max count", {
      count: rawSegments.length,
      max: MAX_SEGMENTS,
    });
  }
  return null;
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

function buildEmptyPlatformScanResult({ tenantCode, segments, dryRun, standardizeOptions }) {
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
        dryRun,
      },
    },
    options: { mode: "matrix", enablePunctGapFold: standardizeOptions.enablePunctGapFold === true },
  });
}

function computeSegmentsHashInfo(normalizedSegments) {
  const segmentsHash = hashNormalizedSegments(normalizedSegments);
  const segmentsHashFull = crypto
    .createHash("sha256")
    .update(stableStringify(normalizedSegments))
    .digest("hex");
  return { segmentsHash, segmentsHashFull };
}

function computeScanResultHash(scanResult) {
  const payload = stableStringify(scanResult);
  const hash = crypto.createHash("sha256").update(payload).digest("hex");
  return hash.slice(0, 32);
}

function isUniqueViolation(error) {
  const message = String(error?.message || "");
  return message.includes("Unique constraint") || message.includes("unique constraint") || message.includes("idempotencyKey");
}

async function tryReuseJob({ deps, idempotencyKey }) {
  const existing = await deps.machineReviewJobRepo.findByIdempotencyKey({ idempotencyKey });
  if (!existing) return null;
  const ageMs = Date.now() - new Date(existing.createdAt).getTime();
  if (ageMs > IDEMPOTENCY_WINDOW_MS) return null;
  return existing;
}

function safeParseSummary(summary) {
  if (!summary || typeof summary !== "string") return null;
  try {
    return JSON.parse(summary);
  } catch (_error) {
    return null;
  }
}

function logScan({
  tenantId,
  taskId,
  provider,
  configVersion,
  dryRun,
  includeLegacy,
  segmentsCount,
  totalTextLen,
  hitsCount,
  durationMs,
  idempotencyKey,
  segmentsHash,
  scanResultHash,
  idempotencyReused,
}) {
  console.info("[machine-review.platform-scan]", {
    tenantId,
    taskId,
    provider,
    configVersion,
    dryRun,
    includeLegacy,
    segmentsCount,
    totalTextLen,
    hitsCount,
    durationMs,
    idempotencyKey,
    segmentsHash,
    scanResultHash,
    idempotencyReused,
  });
}

function warnHashMismatch({ jobId, idempotencyKey, provider, configVersion, oldHash, newHash }) {
  console.warn("[machine-review.platform-scan.idempotency-hash-mismatch]", {
    jobId,
    idempotencyKey,
    provider,
    configVersion,
    oldHash,
    newHash,
  });
}

function buildScanResponse({ taskId, jobId, scanResult, includeLegacy, legacyMeta, dryRun }) {
  const body = {
    ok: true,
    jobId,
    taskId,
    provider: scanResult.provider,
    configVersion: scanResult.configVersion,
    scanResult,
  };
  if (includeLegacy) {
    body.meta = {
      dryRun,
      ...legacyMeta,
    };
  }
  return { status: 200, body };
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

function buildStructuredMetadata(book, standardizeOptions = {}) {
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
  const author = standardizeText(book.author || "", standardizeOptions);
  return {
    title: standardizeText(book.title || "", standardizeOptions),
    subtitle: "",
    contributors: author ? [{ role: "AUTHOR", name: author }] : [],
    publisher: standardizeText(book.publisher || "", standardizeOptions),
    series: "",
    themes: [],
  };
}

function buildMetadataHits({ metadata, snapshot }) {
  const entityHits = detectEntitiesFromMetadata({ metadata, snapshot });
  const themeHits = detectThemesFromMetadata({ metadata, snapshot });
  return [...entityHits, ...themeHits];
}

export async function scanPlatformMachineReview({ deps, req }) {
  const startedAt = Date.now();
  const { taskId, segments, triggeredBy } = req.body || {};
  const standardizeOptions = await getStandardizeOptions(deps);
  const standardizedSegments = standardizeSegments(segments, standardizeOptions);
  if (!taskId || standardizedSegments.length === 0) {
    return { status: 400, body: { error: "taskId and segments are required" } };
  }

  const segmentValidationError = validateSegments(segments);
  if (segmentValidationError) return segmentValidationError;
  const normalizedSegmentsForIdempotency = normalizeSegmentsForIdempotency(segments);
  const textStats = computeTextStats(normalizedSegmentsForIdempotency);
  if (textStats.error) return textStats.error;
  const totalTextLen = textStats.totalTextLen;

  const task = await deps.taskRepo.findTaskById({ id: toInt(taskId, null) });
  if (!task) return { status: 404, body: { error: "task not found" } };

  const dryRun = String(req.query?.dryRun || "").toLowerCase() === "true";
  const includeLegacy = String(req.query?.includeLegacy || "") === "1";
  const tenantCode = String(req.user?.tenantCode || "");
  const { groups, activeVersion } = await loadPlatformMatrixGroups(deps, tenantCode);
  const librarySnapshot = await resolvePlatformSensitiveLibrarySnapshot(deps);
  const hasMatrix = groups.length > 0 && activeVersion;
  const hasLibrary = Boolean(librarySnapshot?.configVersion);
  if (!hasMatrix && !hasLibrary) {
    const scanResult = buildEmptyPlatformScanResult({ tenantCode, segments: standardizedSegments, dryRun, standardizeOptions });
    const scanResultHash = computeScanResultHash(scanResult);
    const durationMs = Date.now() - startedAt;
    logScan({
      tenantId: tenantCode,
      taskId: task.id,
      provider: scanResult.provider,
      configVersion: scanResult.configVersion,
      dryRun,
      includeLegacy,
      segmentsCount: normalizedSegmentsForIdempotency.length,
      totalTextLen,
      hitsCount: scanResult.hits.length,
      durationMs,
      idempotencyKey: null,
      segmentsHash: null,
      scanResultHash,
      idempotencyReused: false,
    });
    return buildScanResponse({
      taskId: task.id,
      jobId: null,
      scanResult,
      includeLegacy,
      legacyMeta: {
        charged: false,
        idempotencyReused: false,
        hashes: {
          segmentsHash: null,
          scanResultHash,
        },
        legacy: {
          totalHits: 0,
          findingsCount: 0,
        },
      },
      dryRun,
    });
  }

  const rulesSnapshot = {
    configVersion: librarySnapshot.configVersion || (activeVersion ? activeVersion.ruleVersion : null),
    matrixGroups: groups,
    terms: librarySnapshot.terms,
    cooccurrences: librarySnapshot.cooccurrences,
    meta: {
      origin: "PLATFORM",
      publishedAt: librarySnapshot.publishedAt || activeVersion?.publishedAt || null,
      distributedAt: activeVersion?.distributedAt || null,
      dryRun,
      libraryVersion: librarySnapshot.configVersion || null,
      matrixVersion: activeVersion?.ruleVersion || null,
    },
  };

  const rulesetHash = computeRulesetHash({
    sensitiveSnapshot: librarySnapshot,
    matrixRules: hasMatrix ? { scope: "platform", version: activeVersion?.ruleVersion || null, groups } : null,
  });

  const scanResult = scanCore({
    tenantId: tenantCode,
    provider: SCAN_PROVIDER.PLATFORM,
    segments: standardizedSegments,
    rulesSnapshot,
    options: { mode: "matrix", enablePunctGapFold: standardizeOptions.enablePunctGapFold === true },
  });
  const book = await loadTaskBook(deps, task);
  const metadata = buildStructuredMetadata(book, standardizeOptions);
  const listHit = detectListByIsbn(task.isbn, librarySnapshot.lists);
  const listSignals = buildListSignalHits({ listHit, configVersion: librarySnapshot.configVersion });
  const metadataHits = buildMetadataHits({ metadata, snapshot: librarySnapshot });
  scanResult.hits = sortHitsWithPriority([...listSignals, ...metadataHits, ...scanResult.hits]);
  recomputeSummary(scanResult);

  const { segmentsHash, segmentsHashFull } = computeSegmentsHashInfo(normalizedSegmentsForIdempotency);
  const scanResultHash = computeScanResultHash(scanResult);
  const idempotencyKey = createIdempotencyKey({
    tenantId: tenantCode,
    taskId: task.id,
    provider: scanResult.provider,
    configVersion: scanResult.configVersion,
    segmentsHash,
  });

  if (dryRun) {
    const durationMs = Date.now() - startedAt;
    logScan({
      tenantId: tenantCode,
      taskId: task.id,
      provider: scanResult.provider,
      configVersion: scanResult.configVersion,
      dryRun,
      includeLegacy,
      segmentsCount: normalizedSegmentsForIdempotency.length,
      totalTextLen,
      hitsCount: scanResult.hits.length,
      durationMs,
      idempotencyKey,
      segmentsHash,
      scanResultHash,
      idempotencyReused: false,
    });
    return buildScanResponse({
      taskId: task.id,
      jobId: null,
      scanResult,
      includeLegacy,
      legacyMeta: {
        idempotencyKey,
        idempotencyReused: false,
        hashes: {
          segmentsHash,
          scanResultHash,
        },
        segmentsHashFull,
      },
      dryRun,
    });
  }

  const reusedJob = await tryReuseJob({ deps, idempotencyKey });
  if (reusedJob) {
    const existingSummary = safeParseSummary(reusedJob.summary);
    const oldHash = existingSummary?.context?.scanResultHash || null;
    const reusedHashMismatch = Boolean(oldHash) && oldHash !== scanResultHash;
    if (reusedHashMismatch) {
      warnHashMismatch({
        jobId: reusedJob.id,
        idempotencyKey,
        provider: scanResult.provider,
        configVersion: scanResult.configVersion,
        oldHash,
        newHash: scanResultHash,
      });
    }
    const durationMs = Date.now() - startedAt;
    logScan({
      tenantId: tenantCode,
      taskId: task.id,
      provider: scanResult.provider,
      configVersion: scanResult.configVersion,
      dryRun,
      includeLegacy,
      segmentsCount: normalizedSegmentsForIdempotency.length,
      totalTextLen,
      hitsCount: scanResult.hits.length,
      durationMs,
      idempotencyKey,
      segmentsHash,
      scanResultHash,
      idempotencyReused: true,
    });
    return buildScanResponse({
      taskId: task.id,
      jobId: reusedJob.id,
      scanResult,
      includeLegacy,
      legacyMeta: {
        charged: false,
        idempotencyKey,
        idempotencyReused: true,
        hashes: {
          segmentsHash,
          scanResultHash,
          reusedHashMismatch,
        },
      },
      dryRun,
    });
  }

  let job;
  try {
    job = await deps.machineReviewJobRepo.create({
      data: {
        taskId: task.id,
        status: "RUNNING",
        triggeredBy: triggeredBy ? String(triggeredBy) : req.user.id,
        ruleVersion: activeVersion.ruleVersion,
        model: "PLATFORM_MATRIX",
        idempotencyKey,
        startedAt: new Date(),
        effectiveAt: new Date(),
        rulesetHash,
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      const existing = await deps.machineReviewJobRepo.findByIdempotencyKey({ idempotencyKey });
      if (existing) {
        const existingSummary = safeParseSummary(existing.summary);
        const oldHash = existingSummary?.context?.scanResultHash || null;
        const reusedHashMismatch = Boolean(oldHash) && oldHash !== scanResultHash;
        if (reusedHashMismatch) {
          warnHashMismatch({
            jobId: existing.id,
            idempotencyKey,
            provider: scanResult.provider,
            configVersion: scanResult.configVersion,
            oldHash,
            newHash: scanResultHash,
          });
        }
        const durationMs = Date.now() - startedAt;
        logScan({
          tenantId: tenantCode,
          taskId: task.id,
          provider: scanResult.provider,
          configVersion: scanResult.configVersion,
          dryRun,
          includeLegacy,
          segmentsCount: normalizedSegmentsForIdempotency.length,
          totalTextLen,
          hitsCount: scanResult.hits.length,
          durationMs,
          idempotencyKey,
          segmentsHash,
          scanResultHash,
          idempotencyReused: true,
        });
        return buildScanResponse({
          taskId: task.id,
          jobId: existing.id,
          scanResult,
          includeLegacy,
          legacyMeta: {
            charged: false,
            idempotencyKey,
            idempotencyReused: true,
            hashes: {
              segmentsHash,
              scanResultHash,
              reusedHashMismatch,
            },
          },
          dryRun,
        });
      }
    }
    throw error;
  }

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

  const legacyTotals = {
    totalHits: scanResult.hits.length,
    findingsCount: scanResult.hits.length,
  };

  await deps.machineReviewJobRepo.update({
    where: { id: job.id },
    data: {
      status: "DONE",
      finishedAt: new Date(),
      summary: JSON.stringify({
        totalHits: legacyTotals.totalHits,
        categories: findings.reduce((acc, finding) => {
          const key = finding.dimension || "UNKNOWN";
          acc[key] = (acc[key] || 0) + 1;
          return acc;
        }, {}),
        context: {
          origin: "PLATFORM",
          provider: scanResult.provider,
          configVersion: scanResult.configVersion,
          ruleVersion: activeVersion.ruleVersion,
          publishedAt: activeVersion.publishedAt,
          distributedAt: activeVersion.distributedAt,
          dryRun,
          idempotencyKey,
          segmentsHash,
          scanResultHash,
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

  const durationMs = Date.now() - startedAt;
  logScan({
    tenantId: tenantCode,
    taskId: task.id,
    provider: scanResult.provider,
    configVersion: scanResult.configVersion,
    dryRun,
    includeLegacy,
    segmentsCount: normalizedSegmentsForIdempotency.length,
    totalTextLen,
    hitsCount: scanResult.hits.length,
    durationMs,
    idempotencyKey,
    segmentsHash,
    scanResultHash,
    idempotencyReused: false,
  });

  return buildScanResponse({
    taskId: task.id,
    jobId: job.id,
    scanResult,
    includeLegacy,
    legacyMeta: {
      charged,
      idempotencyKey,
      idempotencyReused: false,
      hashes: {
        segmentsHash,
        scanResultHash,
      },
      segmentsHashFull,
      legacy: legacyTotals,
    },
    dryRun,
  });
}
