import { standardizeText } from "../text/standardizeText.js";
import { getHansEngineLabel } from "../text/hansConvert.js";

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
  };
}
