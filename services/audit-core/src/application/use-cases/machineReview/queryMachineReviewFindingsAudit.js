import { toInt } from "../../../shared/http/params.js";

function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}

function asUpper(value) {
  return typeof value === "string" && value.trim() ? value.trim().toUpperCase() : null;
}

function normalizeListType(value) {
  const normalized = asUpper(value);
  if (normalized === "BLACK" || normalized === "BLACKLIST") return "BLACKLIST";
  if (normalized === "WHITE" || normalized === "WHITELIST") return "WHITELIST";
  return null;
}

function toDateOrNull(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function normalizeFilters(req, params = {}) {
  const source = params && typeof params === "object" ? params : (req?.query || {});
  return {
    rulesetHash: typeof source.rulesetHash === "string" && source.rulesetHash.trim() ? source.rulesetHash.trim() : null,
    effectiveAtStart: toDateOrNull(source.effectiveAtStart ?? source.effectiveAtFrom),
    effectiveAtEnd: toDateOrNull(source.effectiveAtEnd ?? source.effectiveAtTo),
    ruleTrack: asUpper(source.ruleTrack),
    ruleType: asUpper(source.ruleType),
    listType: normalizeListType(source.listType),
    decision: asUpper(source.decision),
    limit: toInt(source.limit, 200),
  };
}

function getRuleEvidenceFromFinding(finding) {
  const hit = asObject(asObject(finding?.normalizationJson)?.hit);
  const ruleEvidence = asObject(hit?.ruleEvidence);
  if (ruleEvidence) return ruleEvidence;

  const ruleType = asUpper(finding?.ruleType);
  if (!ruleType) return null;

  if (ruleType === "LIST") {
    const listType = normalizeListType(finding?.context);
    return {
      ruleId: finding?.ruleId ?? null,
      ruleType,
      ruleTrack: "AUTHORITATIVE_METADATA",
      listType,
      decisionSemantic: listType === "BLACKLIST" ? "DENY" : listType === "WHITELIST" ? "EXEMPT" : null,
      matchKey: finding?.term ?? null,
      source: "METADATA",
    };
  }

  return {
    ruleId: finding?.ruleId ?? null,
    ruleType,
    ruleTrack: "ELEMENT_BASED",
    relation: ruleType === "MATRIX" ? "CO_OCCURRENCE" : "NONE",
    elements: finding?.term ? [finding.term] : [],
    scope: "UNKNOWN",
    conditions: null,
  };
}

function getLocatorSummary(finding) {
  const locator = asObject(asObject(asObject(finding?.normalizationJson)?.hit)?.locator);
  if (!locator) return null;
  return {
    span: asObject(locator.span) || null,
    sourceScope: locator.sourceScope ?? null,
    locatorLevel: locator.locatorLevel ?? null,
    snippet: typeof locator.snippet === "string" ? locator.snippet : null,
  };
}

function inferDecision({ ruleType, listType, hasAnySignal }) {
  if (ruleType === "LIST" && listType === "BLACKLIST") {
    return { decision: "PROHIBIT", reason: "LIST_BLACKLIST" };
  }
  if (ruleType === "LIST" && listType === "WHITELIST") {
    return { decision: "EXEMPT", reason: "LIST_WHITELIST" };
  }
  if (ruleType && ruleType !== "LIST") {
    return { decision: "REVIEW", reason: "RULE_HITS" };
  }
  if (!hasAnySignal) {
    return { decision: "NONE", reason: "NO_HITS" };
  }
  return { decision: "REVIEW", reason: "UNKNOWN" };
}

function mapAuditItem(finding) {
  const ruleEvidence = getRuleEvidenceFromFinding(finding);
  const ruleType = asUpper(finding?.ruleType);
  const listType = normalizeListType(ruleEvidence?.listType);
  const hasAnySignal = Boolean(ruleType || finding?.term || asObject(asObject(finding?.normalizationJson)?.hit));
  const decisionSummary = inferDecision({ ruleType, listType, hasAnySignal });

  return {
    jobId: finding?.jobId ?? null,
    taskId: finding?.taskId ?? null,
    effectiveAt: finding?.job?.effectiveAt ?? null,
    rulesetHash: finding?.rulesetHash ?? finding?.job?.rulesetHash ?? null,
    findingId: finding?.id ?? null,
    ruleId: finding?.ruleId ?? null,
    ruleType: finding?.ruleType ?? null,
    decisionSummary,
    decision: decisionSummary.decision,
    ruleEvidence,
    locator: getLocatorSummary(finding),
  };
}

function matchesFilter(item, filters) {
  if (filters.ruleTrack && asUpper(item?.ruleEvidence?.ruleTrack) !== filters.ruleTrack) return false;
  if (filters.ruleType && asUpper(item?.ruleType) !== filters.ruleType) return false;
  if (filters.listType) {
    if (asUpper(item?.ruleType) !== "LIST") return false;
    if (normalizeListType(item?.ruleEvidence?.listType) !== filters.listType) return false;
  }
  if (filters.decision && asUpper(item?.decisionSummary?.decision) !== filters.decision) return false;
  return true;
}

export async function queryMachineReviewFindingsAudit({ deps, req, params }) {
  const filters = normalizeFilters(req, params);

  const jobWhere = {};
  if (filters.effectiveAtStart || filters.effectiveAtEnd) {
    jobWhere.effectiveAt = {};
    if (filters.effectiveAtStart) jobWhere.effectiveAt.gte = filters.effectiveAtStart;
    if (filters.effectiveAtEnd) jobWhere.effectiveAt.lte = filters.effectiveAtEnd;
  }
  if (filters.rulesetHash) {
    jobWhere.rulesetHash = filters.rulesetHash;
  }

  const where = {};
  if (filters.rulesetHash) {
    where.rulesetHash = filters.rulesetHash;
  }
  if (filters.ruleType) {
    where.ruleType = filters.ruleType;
  }
  if (Object.keys(jobWhere).length > 0) {
    where.job = jobWhere;
  }

  const findings = await deps.machineReviewFindingRepo.findManyForAudit({
    where,
    orderBy: [{ createdAt: "desc" }],
    take: Math.min(Math.max(filters.limit || 200, 1), 1000),
  });

  const items = findings.map(mapAuditItem).filter((item) => matchesFilter(item, filters));
  return { items };
}

export default queryMachineReviewFindingsAudit;
