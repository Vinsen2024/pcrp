import { standardizeText } from "../text/standardizeText.js";
import { getHansEngineLabel } from "../text/hansConvert.js";
import { buildRuleEvidenceFromHit } from "./findingRuleMeta.js";
import { toElementRefFromHitTerm } from "./elementRef.js";

const MATCH_SOURCE_VALUES = new Set([
  "PRIMARY",
  "ALIAS",
  "VARIANT",
  "CODE",
  "LIST",
  "MATRIX",
  "COOCCUR",
  "UNKNOWN",
]);

function toUpper(value) {
  return typeof value === "string" && value.trim() ? value.trim().toUpperCase() : null;
}

function normalizeMatchSource(hit) {
  const explain = hit?.explain || {};
  const candidates = [
    explain.matchSource,
    explain.evidence?.matchSource,
    explain.ruleType,
    explain.evidence?.ruleType,
    explain.matchedBy,
    explain.evidence?.matchedBy,
    hit?.type,
  ];

  for (let i = 0; i < candidates.length; i += 1) {
    const normalized = toUpper(candidates[i]);
    if (normalized && MATCH_SOURCE_VALUES.has(normalized)) {
      return normalized;
    }
  }

  if (Array.isArray(hit?.termCompanions) && hit.termCompanions.length > 0) return "VARIANT";

  return "UNKNOWN";
}

function normalizeMatchedText(hit) {
  const explainMatchedText = hit?.explain?.evidence?.matchedText;
  if (typeof explainMatchedText === "string" && explainMatchedText) return explainMatchedText;

  const variant = Array.isArray(hit?.termCompanions) && hit.termCompanions.length > 0
    ? hit.termCompanions[0]
    : hit?.variant;
  if (typeof variant === "string" && variant) return variant;

  const locationValue = hit?.location?.value;
  if (typeof locationValue === "string" && locationValue) return locationValue;

  return null;
}

function normalizeCanonical(hit) {
  const candidates = [
    hit?.termMain,
    hit?.entity?.name,
    hit?.theme?.code,
    hit?.theme?.name,
    hit?.explain?.entity?.name,
    hit?.explain?.theme?.code,
    hit?.explain?.theme?.name,
  ];

  for (let i = 0; i < candidates.length; i += 1) {
    const value = candidates[i];
    if (typeof value === "string" && value) {
      return value;
    }
  }

  return null;
}

function normalizeMatchedBy(hit) {
  const explain = hit?.explain || {};
  const matchedBy = explain.matchedBy
    ?? explain.evidence?.matchedBy
    ?? explain.entity?.matchedBy
    ?? explain.theme?.matchedBy
    ?? null;
  return matchedBy == null ? null : String(matchedBy);
}

function buildStandardizeFlags(options = {}) {
  return {
    nfkc: options?.enableNFKC === true,
    hans: options?.enableHans === true,
    gapfold: options?.enablePunctGapFold === true,
  };
}

function buildStandardizedTextSample(hit, options = {}) {
  const matchedText = normalizeMatchedText(hit);
  if (typeof matchedText !== "string" || !matchedText) return null;
  const sample = standardizeText(matchedText, options);
  if (!sample) return null;
  return sample.length > 80 ? `${sample.slice(0, 80)}…` : sample;
}

function buildStrategyVersion(options = {}) {
  let version = "norm-v1";
  if (options?.enableNFKC) version += "+nfkc";
  if (options?.enableHans) version += "+hans";
  if (options?.enablePunctGapFold) version += "+gapfold";
  return version;
}


function mapAuthoritativeListType(raw) {
  const value = toUpper(raw);
  if (value === "WHITE" || value === "WHITELIST") return "WHITELIST";
  if (value === "BLACK" || value === "BLACKLIST") return "BLACKLIST";
  return value || null;
}

function buildLocator(hit) {
  const spanStart = Number.isFinite(Number(hit?.span?.start)) ? Number(hit.span.start) : null;
  const spanEnd = Number.isFinite(Number(hit?.span?.end)) ? Number(hit.span.end) : null;
  const hasSpan = spanStart != null && spanEnd != null;
  const snippet = typeof hit?.snippet === "string" && hit.snippet ? hit.snippet : null;
  const location = hit?.location && typeof hit.location === "object"
    ? {
        source: hit.location.source ?? null,
        field: hit.location.field ?? null,
        chapter: hit.location.chapter ?? null,
        page: hit.location.page ?? null,
        paragraph: hit.location.paragraph ?? null,
        segmentIndex: hit.location.segmentIndex ?? null,
      }
    : null;
  return {
    span: hasSpan ? { start: spanStart, end: spanEnd } : null,
    offset: hasSpan ? { startOffset: spanStart, endOffset: spanEnd } : null,
    snippet,
    location,
    sourceScope: location?.segmentIndex != null ? "WINDOW" : "PARAGRAPH",
    locatorLevel: hasSpan ? "SPAN" : "PARAGRAPH",
  };
}

function buildListEvidence(hit) {
  const explain = hit?.explain || {};
  const firstGroup = Array.isArray(explain.matchedGroups) && explain.matchedGroups.length > 0
    ? explain.matchedGroups[0]
    : null;
  if (toUpper(explain.ruleType) !== "LIST" && toUpper(hit?.type) !== "LIST_SIGNAL") return null;

  const listType = mapAuthoritativeListType(explain.listType);
  return {
    authoritativeRule: true,
    listId: firstGroup?.groupId ?? null,
    listType,
    matchKey: hit?.termMain ?? null,
    source: "metadata",
    effect: listType === "BLACKLIST" ? "DENY" : listType === "WHITELIST" ? "EXEMPT" : null,
    groupId: firstGroup?.groupId ?? null,
    itemId: firstGroup?.itemId ?? null,
  };
}

function buildMatrixEvidence(hit) {
  const explain = hit?.explain || {};
  const isMatrix = toUpper(explain.ruleType) === "MATRIX"
    || (toUpper(hit?.type) === "COMPOSITE" && explain?.ruleId != null);
  if (!isMatrix) return null;

  const highlights = Array.isArray(explain.highlights) ? explain.highlights : [];
  const anchors = [];
  const contexts = [];
  highlights.forEach((item, index) => {
    const ref = toElementRefFromHitTerm({
      elementKind: "TERM",
      elementId: item?.elementId ?? item?.termId ?? null,
      canonical: item?.term ?? item?.canonical ?? null,
      language: item?.language ?? null,
    });
    if (!ref) return;
    if (index === 0) anchors.push(ref);
    else contexts.push(ref);
  });

  return {
    elements: { anchors, contexts },
    anchors,
    contexts,
    legacyElements: {
      anchors: anchors.map((item) => item.canonical),
      contexts: contexts.map((item) => item.canonical),
    },
    relation: "CO_OCCURRENCE",
    conditions: {
      slop: explain.slop ?? null,
      order: "ANY",
      window: explain.segmentIndex != null ? "WINDOW" : "PARAGRAPH",
    },
  };
}


function resolveMatchKind(hit) {
  const source = normalizeMatchSource(hit);
  if (source === "ALIAS") return "ALIAS";
  if (source === "VARIANT") return "VARIANT";
  if (source === "CODE") return "EXACT";
  if (source === "MATRIX") return "NORMALIZED";
  if (source === "COOCCUR") return "NORMALIZED";
  if (source === "LIST") return "EXACT";
  if (source === "PRIMARY") return "EXACT";
  return "NORMALIZED";
}

function resolveMatchLanguage(hit) {
  const explain = hit?.explain || {};
  return explain?.evidence?.language
    ?? explain?.language
    ?? hit?.language
    ?? null;
}

function buildHitMatch(hit) {
  return {
    matchKind: resolveMatchKind(hit),
    matchedText: normalizeMatchedText(hit),
    canonical: normalizeCanonical(hit),
    language: resolveMatchLanguage(hit),
  };
}

function buildHitEvidence(hit) {
  return {
    evidenceKind: "LEXICAL",
    locator: buildLocator(hit),
    listEvidence: buildListEvidence(hit),
    matrixEvidence: buildMatrixEvidence(hit),
    ruleEvidence: buildRuleEvidenceFromHit(hit),
    evidenceScore: null,
    evidencePayload: null,
    match: buildHitMatch(hit),
  };
}

function normalizeRule(hit) {
  const explain = hit?.explain || {};
  return {
    ruleId: explain.ruleId ?? null,
    ruleName: explain.ruleName ?? null,
    ruleType: explain.ruleType ?? null,
  };
}

export function buildNormalizationJsonFromHit(hit, options = {}) {
  const hansEnabled = options?.enableHans === true;
  const standardizedTextSample = buildStandardizedTextSample(hit, options);
  const hansEngine = hansEnabled && standardizedTextSample ? getHansEngineLabel() : null;

  return {
    matchSource: normalizeMatchSource(hit),
    matchedText: normalizeMatchedText(hit),
    matchedBy: normalizeMatchedBy(hit),
    canonical: normalizeCanonical(hit),
    rule: normalizeRule(hit),
    strategyVersion: buildStrategyVersion(options),
    hansEngine,
    standardizeFlags: buildStandardizeFlags(options),
    standardizedTextSample,
    hit: buildHitEvidence(hit),
  };
}
