import { resolveSensitiveLibrarySnapshot } from "./sensitiveLibrarySnapshot.js";
import { resolveMatrixRules } from "./helpers.js";
import { computeRulesetHash } from "../../../domain/machineReview/rulesetHash.js";

function asUpper(value) {
  return typeof value === "string" && value.trim() ? value.trim().toUpperCase() : null;
}

function normalizeListType(value) {
  const normalized = asUpper(value);
  if (normalized === "BLACK" || normalized === "BLACKLIST") return "BLACKLIST";
  if (normalized === "WHITE" || normalized === "WHITELIST") return "WHITELIST";
  return null;
}

function toIso(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function containsKeyword(rule, q) {
  if (!q) return true;
  const keyword = q.toLowerCase();
  return String(rule.ruleId || "").toLowerCase().includes(keyword)
    || String(rule.summary || "").toLowerCase().includes(keyword);
}

function createElementRule({ ruleType, prefix, item, summaryPrefix, rulesetHash, effectiveAt }) {
  const canonical = String(item?.canonical || item?.name || item?.term || item?.code || "").trim();
  const idPart = item?.id != null ? String(item.id) : canonical;
  const ruleId = `${prefix}:${idPart}`;
  return {
    ruleId,
    ruleType,
    ruleTrack: "ELEMENT_BASED",
    summary: `${summaryPrefix}: ${canonical || idPart}`,
    ruleEvidence: {
      ruleId,
      ruleType,
      ruleTrack: "ELEMENT_BASED",
      scope: "UNKNOWN",
      elements: [{ elementId: item?.elementId ?? null, canonical: canonical || null }],
      relation: "NONE",
      conditions: null,
      semantics: null,
    },
    effectiveAt,
    rulesetHash,
    updatedAt: toIso(item?.updatedAt),
  };
}

function createMatrixRule({ group, rulesetHash, effectiveAt }) {
  const ruleId = `matrix:${group?.id}`;
  const anchors = Array.isArray(group?.anchors) ? group.anchors.map((item) => ({
    elementId: item?.id != null ? `TERM:${item.id}` : null,
    canonical: item?.term ? String(item.term) : null,
  })) : [];
  const contexts = Array.isArray(group?.contexts) ? group.contexts.map((item) => ({
    elementId: item?.id != null ? `TERM:${item.id}` : null,
    canonical: item?.term ? String(item.term) : null,
  })) : [];
  return {
    ruleId,
    ruleType: "MATRIX",
    ruleTrack: "ELEMENT_BASED",
    summary: `MATRIX: ${group?.name || group?.id || "Unnamed"}`,
    ruleEvidence: {
      ruleId,
      ruleType: "MATRIX",
      ruleTrack: "ELEMENT_BASED",
      scope: "WINDOW",
      elements: { anchors, contexts },
      relation: "CO_OCCURRENCE",
      conditions: {
        slop: Number.isFinite(Number(group?.rule?.slop)) ? Number(group.rule.slop) : null,
        order: "ANY",
        window: "WINDOW",
      },
      semantics: group?.name ? String(group.name) : null,
    },
    effectiveAt,
    rulesetHash,
    updatedAt: toIso(group?.updatedAt),
  };
}

function createListRule({ group, item, rulesetHash, effectiveAt }) {
  const listType = normalizeListType(group?.listType);
  const decisionSemantic = listType === "BLACKLIST" ? "DENY" : listType === "WHITELIST" ? "EXEMPT" : null;
  const ruleId = `list:${group?.id}:${item?.id}`;
  return {
    ruleId,
    ruleType: "LIST",
    ruleTrack: "AUTHORITATIVE_METADATA",
    summary: `LIST ${listType || "UNKNOWN"}: ${group?.groupName || group?.name || "group"} / ${item?.matchValue || item?.id || "item"}`,
    ruleEvidence: {
      ruleId,
      ruleType: "LIST",
      ruleTrack: "AUTHORITATIVE_METADATA",
      semantics: decisionSemantic,
      listId: group?.id ?? null,
      listType,
      decisionSemantic,
      matchKey: item?.matchValue ? String(item.matchValue) : null,
      source: "METADATA",
    },
    effectiveAt,
    rulesetHash,
    updatedAt: toIso(item?.updatedAt || group?.updatedAt),
  };
}

function buildRuleViews({ sensitiveSnapshot, matrixRules, rulesetHash }) {
  const effectiveAt = toIso(sensitiveSnapshot?.publishedAt);
  const rules = [];

  (Array.isArray(sensitiveSnapshot?.terms) ? sensitiveSnapshot.terms : [])
    .forEach((item) => rules.push(createElementRule({ ruleType: "TERM", prefix: "term", item, summaryPrefix: "TERM", rulesetHash, effectiveAt })));

  (Array.isArray(sensitiveSnapshot?.entities) ? sensitiveSnapshot.entities : [])
    .forEach((item) => rules.push(createElementRule({ ruleType: "ENTITY", prefix: "entity", item, summaryPrefix: "ENTITY", rulesetHash, effectiveAt })));

  (Array.isArray(sensitiveSnapshot?.themes) ? sensitiveSnapshot.themes : [])
    .forEach((item) => rules.push(createElementRule({ ruleType: "THEME", prefix: "theme", item, summaryPrefix: "THEME", rulesetHash, effectiveAt })));

  (Array.isArray(matrixRules?.groups) ? matrixRules.groups : [])
    .filter((group) => group?.enabled !== false && group?.rule?.enabled !== false)
    .forEach((group) => rules.push(createMatrixRule({ group, rulesetHash, effectiveAt })));

  const groups = Array.isArray(sensitiveSnapshot?.lists?.groups) ? sensitiveSnapshot.lists.groups : [];
  const items = Array.isArray(sensitiveSnapshot?.lists?.items) ? sensitiveSnapshot.lists.items : [];
  const enabledGroups = new Map(
    groups
      .filter((group) => group?.enabled !== false)
      .map((group) => [Number(group.id), group])
  );

  items
    .filter((item) => item?.enabled !== false)
    .forEach((item) => {
      const group = enabledGroups.get(Number(item?.groupId));
      if (!group) return;
      rules.push(createListRule({ group, item, rulesetHash, effectiveAt }));
    });

  return rules;
}

function applyFilters(rules, query = {}) {
  const ruleTrack = asUpper(query.ruleTrack);
  const ruleType = asUpper(query.ruleType);
  const listType = normalizeListType(query.listType);
  const q = typeof query.q === "string" && query.q.trim() ? query.q.trim() : null;

  return rules.filter((rule) => {
    if (ruleTrack && asUpper(rule.ruleTrack) !== ruleTrack) return false;
    if (ruleType && asUpper(rule.ruleType) !== ruleType) return false;
    if (listType) {
      if (asUpper(rule.ruleType) !== "LIST") return false;
      if (normalizeListType(rule?.ruleEvidence?.listType) !== listType) return false;
    }
    if (!containsKeyword(rule, q)) return false;
    return true;
  });
}

export async function listMachineReviewRules({ deps, req, query }) {
  const tenantId = req?.user?.tenantId || null;
  const tenantCode = String(req?.user?.tenantCode || "");

  const sensitiveSnapshot = await resolveSensitiveLibrarySnapshot(deps, tenantId);
  const matrixRules = await resolveMatrixRules(deps, tenantCode);
  const rulesetHash = computeRulesetHash({ sensitiveSnapshot, matrixRules });

  const rules = buildRuleViews({ sensitiveSnapshot, matrixRules, rulesetHash });
  const items = applyFilters(rules, query || req?.query || {});
  return { items };
}

export default listMachineReviewRules;
