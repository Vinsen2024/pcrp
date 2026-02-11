import crypto from "crypto";
import {
  computePatternsSnapshot,
  loadTenantPatternData,
  matchTenantPatterns,
  normalizeMachineResult,
} from "../../../domain/machineReview/rules.js";
import {
  createIdempotencyKey,
  hashNormalizedSegments,
  normalizeFieldName,
  scanMachineReview as scanCore,
  stableStringify,
} from "../../../domain/machineReview/scanCore.js";
import { SCAN_PROVIDER, incrementSummary } from "../../../domain/machineReview/dto.js";
import { decisionEvaluator } from "../../../domain/machineReview/decisionEvaluator.js";
import { buildNormalizationJsonFromHit } from "../../../domain/machineReview/normalizationSchema.js";
import { deriveRuleMetaFromHit } from "../../../domain/machineReview/findingRuleMeta.js";
import { computeRulesetHash } from "../../../domain/machineReview/rulesetHash.js";
import { assertFindingsRulesetHashConsistency } from "../../../domain/machineReview/assertRulesetHashConsistency.js";
import { detectListByIsbn } from "../../../domain/machineReview/detectors/detectListByIsbn.js";
import { detectEntitiesFromMetadata } from "../../../domain/machineReview/detectors/detectEntitiesFromMetadata.js";
import { detectThemesFromMetadata } from "../../../domain/machineReview/detectors/detectThemesFromMetadata.js";
import { ensureConfig, getStandardizeOptions, resolveMatrixRules } from "./helpers.js";
import { resolveSensitiveLibrarySnapshot } from "./sensitiveLibrarySnapshot.js";
import { standardizeSegments, standardizeText } from "../../../domain/text/standardizeText.js";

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

function toFindingFromHit({ hit, jobId, taskId, useMatrix, standardizeOptions, rulesetHash }) {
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
  const dimensionFromExplain = useMatrix
    ? hit?.explain?.ruleName
    : hit?.explain?.evidence?.dimension;
  const ruleMeta = deriveRuleMetaFromHit(hit);
  // Evidence fields are normalized into normalizationJson.hit and should be read from there first.
  const normalizationJson = buildNormalizationJsonFromHit(hit, standardizeOptions);

  return {
    jobId,
    taskId,
    source,
    field,
    dimension: String(dimensionFromExplain || "SENSITIVE"),
    term: String(hit?.termMain || ""),
    variant,
    context,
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

function buildCategorySummary(findings) {
  const categories = {};
  findings.forEach((finding) => {
    const dimension = String(finding.dimension || "UNKNOWN");
    categories[dimension] = (categories[dimension] || 0) + 1;
  });
  return categories;
}

function buildScanResponse({ taskId, jobId, scanResult, includeLegacy, legacyMeta, dryRun, includeDecision, decision }) {
  const body = {
    ok: true,
    jobId,
    taskId,
    provider: scanResult.provider,
    configVersion: scanResult.configVersion,
    scanResult,
  };
  if (includeDecision) {
    body.decision = decision;
  }
  if (includeLegacy) {
    body.meta = {
      dryRun,
      ...legacyMeta,
    };
  }
  return { status: 200, body };
}

function isUniqueViolation(error) {
  const message = String(error?.message || "");
  return message.includes("Unique constraint") || message.includes("unique constraint") || message.includes("idempotencyKey");
}

async function tryReuseJob({ deps, idempotencyKey }) {
  const existing = await deps.machineReviewJobWriteRepo.findByIdempotencyKey({ idempotencyKey });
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
  console.info("[machine-review.scan]", {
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
  console.warn("[machine-review.scan.idempotency-hash-mismatch]", {
    jobId,
    idempotencyKey,
    provider,
    configVersion,
    oldHash,
    newHash,
  });
}

function parseIncludeDecision(req) {
  return String(req.query?.includeDecision || "") === "1";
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
  hits.forEach((hit) => incrementSummary(nextSummary, { type: hit.type, level: hit.level }));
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

async function recordListDecisionEvent({
  deps,
  tenantId,
  task,
  decision,
  listHit,
  configVersion,
}) {
  if (!tenantId || !task?.bookId) return;
  if (!decision || !["AUTO_PASS", "AUTO_BLOCK"].includes(decision.action)) return;
  if (!listHit?.matched) return;
  const windowStart = new Date(Date.now() - IDEMPOTENCY_WINDOW_MS);
  const duplicate = await deps.reviewDecisionEventRepo.findRecentDuplicate({
    tenantId,
    taskId: task.id,
    configVersion,
    action: decision.action,
    windowStart,
  });
  if (duplicate) return;
  const groupsSummary = Array.isArray(decision.list?.groupsSummary) ? decision.list.groupsSummary : [];
  const groupNames = groupsSummary.map((group) => group.groupName).filter(Boolean);
  const details = {
    isbn: task.isbn,
    matchedGroups: Array.isArray(listHit.groups) ? listHit.groups : [],
    snapshotVersion: configVersion,
  };
  await deps.reviewDecisionEventRepo.createEvent({
    data: {
      tenantId,
      bookId: task.bookId,
      taskId: task.id,
      kind: "LIST_DECISION",
      listType: decision.list?.listType || listHit.listType,
      groupId: groupsSummary.length === 1 ? groupsSummary[0].groupId : null,
      groupName: groupNames.join("、") || "名单命中",
      action: decision.action,
      configVersion,
      detailsJson: JSON.stringify(details),
    },
  });
}

export async function scanMachineReview({ deps, req }) {
  const startedAt = Date.now();
  const { taskId, segments, ruleVersion, model, triggeredBy, selectedRuleId } = req.body || {};
  if (!taskId || !Array.isArray(segments)) {
    return { status: 400, body: { error: "taskId and segments are required" } };
  }

  const segmentValidationError = validateSegments(segments);
  if (segmentValidationError) return segmentValidationError;

  const standardizeOptions = await getStandardizeOptions(deps);
  const normalizedSegments = normalizeSegmentsForIdempotency(segments);
  const standardizedSegments = standardizeSegments(segments, standardizeOptions);
  const textStats = computeTextStats(normalizedSegments);
  if (textStats.error) return textStats.error;
  const totalTextLen = textStats.totalTextLen;

  const task = await deps.taskRepo.findTaskById({ id: Number(taskId) });
  if (!task) return { status: 404, body: { error: "task not found" } };
  const book = await loadTaskBook(deps, task);
  const structuredMetadata = buildStructuredMetadata(book, standardizeOptions);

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
  const includeDecision = parseIncludeDecision(req);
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

  const useMatrix = matrixEnabled && matrixGroups.length > 0;
  const resolvedSensitiveSnapshot = await resolveSensitiveLibrarySnapshot(deps, tenantId);
  if (!effectiveRuleVersion && resolvedSensitiveSnapshot.configVersion) {
    effectiveRuleVersion = resolvedSensitiveSnapshot.configVersion;
  }
  const scanConfigVersion = useMatrix ? effectiveRuleVersion : resolvedSensitiveSnapshot.configVersion;
  const sensitiveSnapshot = useMatrix
    ? {
        configVersion: scanConfigVersion,
        terms: [],
        cooccurrences: [],
        lists: resolvedSensitiveSnapshot.lists,
        entities: resolvedSensitiveSnapshot.entities,
        themes: resolvedSensitiveSnapshot.themes,
        source: "matrix",
        publishedAt: resolvedSensitiveSnapshot.publishedAt,
      }
    : resolvedSensitiveSnapshot;

  const rulesetHash = computeRulesetHash({
    sensitiveSnapshot: useMatrix ? null : resolvedSensitiveSnapshot,
    matrixRules: useMatrix ? matrixRules : null,
  });

  const metadataHits = buildMetadataHits({
    metadata: structuredMetadata,
    snapshot: resolvedSensitiveSnapshot,
  });
  const listConfigVersion = resolvedSensitiveSnapshot.configVersion || scanConfigVersion || null;
  const listHit = detectListByIsbn(task.isbn, resolvedSensitiveSnapshot.lists);
  const listSignalHits = buildListSignalHits({ listHit, configVersion: listConfigVersion });

  const rulesSnapshot = {
    configVersion: scanConfigVersion,
    matrixGroups,
    terms: sensitiveSnapshot.terms,
    cooccurrences: sensitiveSnapshot.cooccurrences,
    lists: sensitiveSnapshot.lists,
    meta: {
      mode: useMatrix ? "matrix" : "terms",
      matrixScope: matrixRules?.scope || null,
      sensitiveSource: sensitiveSnapshot.source,
      sensitivePublishedAt: sensitiveSnapshot.publishedAt,
      dryRun,
    },
  };

  const scanResult = scanCore({
    tenantId,
    provider: SCAN_PROVIDER.LOCAL,
    segments: standardizedSegments,
    rulesSnapshot,
    options: { mode: useMatrix ? "matrix" : "terms", enablePunctGapFold: standardizeOptions.enablePunctGapFold === true },
  });

  const combinedHits = [...listSignalHits, ...metadataHits, ...scanResult.hits];
  if (combinedHits.length !== scanResult.hits.length) {
    scanResult.hits = sortHitsWithPriority(combinedHits);
    recomputeSummary(scanResult);
  }

  const selectedRuleIdText = String(selectedRuleId || "").trim();
  if (selectedRuleIdText) {
    scanResult.hits = (Array.isArray(scanResult.hits) ? scanResult.hits : []).filter((hit) => {
      const explainRuleId = hit?.explain?.ruleId;
      if (explainRuleId && String(explainRuleId) === selectedRuleIdText) return true;
      if (String(hit?.type || "").toUpperCase() === "LIST_SIGNAL" && String(explainRuleId || "") === selectedRuleIdText) return true;
      return false;
    });
    recomputeSummary(scanResult);
  }

  let decision = decisionEvaluator({ scanResult, listHit });
  if (listHit?.matched && listConfigVersion) {
    decision = { ...decision, configVersion: listConfigVersion };
  }
  const decisionConfigVersion = decision.configVersion || scanResult.configVersion || listConfigVersion || null;

  const { segmentsHash, segmentsHashFull } = computeSegmentsHashInfo(normalizedSegments);
  const scanResultHash = computeScanResultHash(scanResult);
  const idempotencyKey = createIdempotencyKey({
    tenantId,
    taskId: task.id,
    provider: scanResult.provider,
    configVersion: scanResult.configVersion,
    segmentsHash,
  });

  if (dryRun) {
    const durationMs = Date.now() - startedAt;
    logScan({
      tenantId,
      taskId: task.id,
      provider: scanResult.provider,
      configVersion: scanResult.configVersion,
      dryRun,
      includeLegacy,
      segmentsCount: normalizedSegments.length,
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
      includeDecision,
      decision,
      legacyMeta: {
        idempotencyReused: false,
        hashes: {
          segmentsHash,
          scanResultHash,
        },
        idempotencyKey,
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
    if (decisionConfigVersion) {
      await recordListDecisionEvent({
        deps,
        tenantId,
        task,
        decision,
        listHit,
        configVersion: decisionConfigVersion,
      });
    }
    const durationMs = Date.now() - startedAt;
    logScan({
      tenantId,
      taskId: task.id,
      provider: scanResult.provider,
      configVersion: scanResult.configVersion,
      dryRun,
      includeLegacy,
      segmentsCount: normalizedSegments.length,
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
      includeDecision,
      decision,
      legacyMeta: {
        idempotencyReused: true,
        hashes: {
          segmentsHash,
          scanResultHash,
          reusedHashMismatch,
        },
        idempotencyKey,
      },
      dryRun,
    });
  }

  let job;
  try {
    job = await deps.machineReviewJobWriteRepo.createJob({
      data: {
        taskId: task.id,
        status: "RUNNING",
        triggeredBy: triggeredBy ? String(triggeredBy) : req.user.id,
        ruleVersion: scanResult.configVersion,
        model: model ? String(model) : null,
        idempotencyKey,
        startedAt: new Date(),
        effectiveAt: new Date(),
        rulesetHash,
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      const existing = await deps.machineReviewJobWriteRepo.findByIdempotencyKey({ idempotencyKey });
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
        if (decisionConfigVersion) {
          await recordListDecisionEvent({
            deps,
            tenantId,
            task,
            decision,
            listHit,
            configVersion: decisionConfigVersion,
          });
        }
        const durationMs = Date.now() - startedAt;
        logScan({
          tenantId,
          taskId: task.id,
          provider: scanResult.provider,
          configVersion: scanResult.configVersion,
          dryRun,
          includeLegacy,
          segmentsCount: normalizedSegments.length,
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
          includeDecision,
          decision,
          legacyMeta: {
            idempotencyReused: true,
            hashes: {
              segmentsHash,
              scanResultHash,
              reusedHashMismatch,
            },
            idempotencyKey,
          },
          dryRun,
        });
      }
    }
    throw error;
  }

  try {
    const findings = scanResult.hits
      .map((hit) => toFindingFromHit({
        hit,
        jobId: job.id,
        taskId: task.id,
        useMatrix,
        standardizeOptions,
        rulesetHash,
      }))
      .filter((finding) => finding.term);

    const summary = {
      totalHits: scanResult.hits.length,
      categories: buildCategorySummary(findings),
    };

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
        findings.push(...matched.findings.map((finding) => ({ ...finding, rulesetHash })));
        summary.totalHits += matched.summary.totalHits;
        Object.entries(matched.summary.categories).forEach(([tag, count]) => {
          summary.categories[tag] = (summary.categories[tag] || 0) + count;
        });
      }
    }

    if (findings.length > 0) {
      assertFindingsRulesetHashConsistency({ job, findings });
      await deps.machineReviewFindingWriteRepo.createManyFindings({ data: findings });

      const signals = findings.map((f) => ({
        isbn: task.isbn,
        recordId: null,
        dimension: useMatrix ? "SENSITIVE_MATRIX" : "SENSITIVE_TERM",
        evidence: {
          term: f.term,
          dimension: f.dimension,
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
        provider: scanResult.provider,
        configVersion: scanResult.configVersion,
        idempotencyKey,
        segmentsHash,
        scanResultHash,
      },
    };

    await deps.machineReviewJobWriteRepo.updateJob({
      id: job.id,
      data: {
        status: "DONE",
        finishedAt: new Date(),
        summary: JSON.stringify(summaryPayload),
      },
    });

    const machineResult = normalizeMachineResult(summary.totalHits || 0);
    await deps.taskRepo.updateTask({
      id: task.id,
      data: { machineResult },
    });

    let usageId = null;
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

    if (decisionConfigVersion) {
      await recordListDecisionEvent({
        deps,
        tenantId,
        task,
        decision,
        listHit,
        configVersion: decisionConfigVersion,
      });
    }

    const durationMs = Date.now() - startedAt;
    logScan({
      tenantId,
      taskId: task.id,
      provider: scanResult.provider,
      configVersion: scanResult.configVersion,
      dryRun,
      includeLegacy,
      segmentsCount: normalizedSegments.length,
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
      includeDecision,
      decision,
      legacyMeta: {
        usageId,
        idempotencyReused: false,
        hashes: {
          segmentsHash,
          scanResultHash,
        },
        idempotencyKey,
      },
      dryRun,
    });
  } catch (error) {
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

    return { status: 500, body: { error: String(error?.message || error) } };
  }
}
