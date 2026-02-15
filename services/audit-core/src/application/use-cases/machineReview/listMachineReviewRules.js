import crypto from "crypto";
import { resolveSensitiveLibrarySnapshot } from "./sensitiveLibrarySnapshot.js";
import { resolveMatrixRules } from "./helpers.js";
import { computeRulesetHash } from "../../../domain/machineReview/rulesetHash.js";
import { normalizeRuleDraftSelector } from './selectorNormalization.js';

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

function stableHash(value) {
  return crypto.createHash("sha256").update(JSON.stringify(value || null)).digest("hex");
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
      scope: ["title"],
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

function buildRuleFromDraft(draft, baseRule) {
  const rawPayload = draft?.payloadJson && typeof draft.payloadJson === "object" ? draft.payloadJson : {};
  const selectorNormalize = normalizeRuleDraftSelector(rawPayload, draft?.ruleType || baseRule?.ruleType || 'TERM');
  const payload = selectorNormalize.normalizedPayload;
  if (selectorNormalize.compatHit && String(process.env.RULE_SELECTOR_COMPAT_MODE || '1') !== '0') {
    console.warn('[rule-selector-compat-hit]', { ruleId: draft?.id, changes: selectorNormalize.changes });
  }
  const ruleId = String(draft.id);
  const ruleType = String(draft.ruleType || baseRule?.ruleType || "TERM").toUpperCase();
  const ruleTrack = String(draft.ruleTrack || baseRule?.ruleTrack || "ELEMENT_BASED").toUpperCase();
  const summary = typeof payload.summary === "string" && payload.summary.trim()
    ? payload.summary.trim()
    : (baseRule?.summary || `${ruleType}: ${ruleId}`);

  let ruleEvidence = baseRule?.ruleEvidence || {
    ruleId,
    ruleType,
    ruleTrack,
    scope: "UNKNOWN",
    relation: ruleType === "MATRIX" ? "CO_OCCURRENCE" : "NONE",
    elements: ruleType === "MATRIX" ? { anchors: [], contexts: [] } : [],
    conditions: null,
    semantics: null,
  };

  if (ruleType === "TERM") {
    const selector = payload?.selector && typeof payload.selector === 'object' ? payload.selector : null;
    const selectorElementId = Array.isArray(selector?.ids) && selector.ids.length > 0
      ? selector.ids[0]
      : null;
    ruleEvidence = {
      ruleId,
      ruleType,
      ruleTrack,
      scope: Array.isArray(payload.scope) ? payload.scope : ["title"],
      relation: "NONE",
      conditions: null,
      semantics: payload.semantics ?? null,
      matchMode: payload.matchMode || "WORD",
      elements: [{
        elementId: selectorElementId,
        canonical: payload.canonical ?? null,
        language: payload.language ?? null,
        dimension1: payload.dimension1 ?? null,
        dimension2: payload.dimension2 ?? null,
        level: payload.level ?? null,
      }],
    };
  }

  if (ruleType === "MATRIX") {
    ruleEvidence = {
      ruleId,
      ruleType,
      ruleTrack,
      scope: payload.scope || "WINDOW",
      relation: "CO_OCCURRENCE",
      elements: {
        anchors: Array.isArray(payload.anchors) ? payload.anchors : [],
        contexts: Array.isArray(payload.contexts) ? payload.contexts : [],
      },
      conditions: {
        slop: payload.slop ?? null,
        order: payload.order || "ANY",
        window: payload.window || "WINDOW",
      },
      matchMode: payload.matchMode || "UNORDERED_DISTANCE",
      semantics: payload.semantics ?? null,
      dimension1: payload.dimension1 ?? null,
      dimension2: payload.dimension2 ?? null,
      level: payload.level ?? null,
    };
  }

  if (ruleType === "LIST") {
    const listType = String(payload.listType || "BLOCKLIST").toUpperCase();
    const normalizedListType = ["ALLOWLIST", "WHITELIST"].includes(listType) ? "ALLOWLIST" : "BLOCKLIST";
    ruleEvidence = {
      ruleId,
      ruleType,
      ruleTrack: "AUTHORITATIVE_METADATA",
      scope: ["title"],
      semantics: normalizedListType === "ALLOWLIST" ? "EXEMPT" : "DENY",
      listType: normalizedListType,
      decisionSemantic: normalizedListType === "ALLOWLIST" ? "EXEMPT" : "DENY",
      matchKey: payload.matchKey ?? null,
      matchMode: "EXACT",
      source: "METADATA",
      dimension1: payload.dimension1 ?? null,
      dimension2: payload.dimension2 ?? null,
      level: payload.level ?? null,
    };
  }

  return {
    ...(baseRule || {}),
    ruleId,
    ruleType,
    ruleTrack,
    summary,
    ruleEvidence,
    updatedAt: toIso(draft.updatedAt) || baseRule?.updatedAt || null,
    createdAt: toIso(draft.createdAt) || null,
    createdBy: draft.createdBy ?? null,
    lastPublishedAt: toIso(draft.lastPublishedAt),
  };
}

function extractMatchMode(rule) {
  const type = String(rule?.ruleType || '').toUpperCase();
  const evidence = rule?.ruleEvidence || {};
  if (type === 'TERM') {
    const mode = String(evidence?.matchMode || '').toUpperCase();
    if (mode === 'PHRASE') return '短语匹配';
    if (mode === 'ORDERED_DISTANCE') return '有序匹配+距离';
    if (mode === 'UNORDERED_DISTANCE') return '无序匹配+距离';
    return '单词匹配';
  }
  if (type === 'MATRIX') {
    const mode = String(evidence?.matchMode || '').toUpperCase();
    if (mode === 'ORDERED_DISTANCE') return '有序匹配+距离';
    if (mode === 'UNORDERED_DISTANCE') return '无序匹配+距离';
    const relation = String(evidence?.relation || '').toUpperCase();
    if (relation.includes('ORDERED')) return '有序匹配+距离';
    return '无序匹配+距离';
  }
  if (type === 'LIST') return '字段完全匹配';
  return '规则匹配';
}

function extractElementCount(rule) {
  const type = String(rule?.ruleType || '').toUpperCase();
  const evidence = rule?.ruleEvidence || {};
  if (type === 'TERM') {
    const rows = Array.isArray(evidence?.elements) ? evidence.elements : [];
    return rows.length;
  }
  if (type === 'MATRIX') {
    const anchors = Array.isArray(evidence?.elements?.anchors) ? evidence.elements.anchors.length : 0;
    const contexts = Array.isArray(evidence?.elements?.contexts) ? evidence.elements.contexts.length : 0;
    return anchors + contexts;
  }
  if (type === 'LIST') return 1;
  return 0;
}

function mergeRulesWithDrafts(activeRules, drafts) {
  const activeMap = new Map(activeRules.map((rule) => [String(rule.ruleId), rule]));
  const mergedMap = new Map();

  activeRules.forEach((rule) => {
    mergedMap.set(String(rule.ruleId), {
      ...rule,
      ruleStatus: "ACTIVE",
      hasUnpublishedChanges: false,
      isInActiveRuleset: true,
      lastPublishedAt: null,
    });
  });

  (Array.isArray(drafts) ? drafts : []).forEach((draft) => {
    const ruleId = String(draft.id);
    const baseRule = activeMap.get(ruleId) || null;
    const fromDraft = buildRuleFromDraft(draft, baseRule);
    const isInActiveRuleset = Boolean(baseRule);
    const activeFingerPrint = baseRule ? stableHash({ summary: baseRule.summary, ruleEvidence: baseRule.ruleEvidence }) : null;
    const draftFingerPrint = stableHash({ summary: fromDraft.summary, ruleEvidence: fromDraft.ruleEvidence });
    const hasUnpublishedChanges = !isInActiveRuleset || activeFingerPrint !== draftFingerPrint || String(draft.status) !== "ACTIVE";

    mergedMap.set(ruleId, {
      ...fromDraft,
      ruleStatus: String(draft.status || "DRAFT").toUpperCase(),
      hasUnpublishedChanges,
      isInActiveRuleset,
      lastPublishedAt: toIso(draft.lastPublishedAt),
    });
  });

  return Array.from(mergedMap.values()).sort((a, b) => String(a.ruleId).localeCompare(String(b.ruleId)));
}

function attachPresentationFields(rule, creatorMap = new Map()) {
  const creator = rule?.createdBy ? creatorMap.get(Number(rule.createdBy)) : null;
  const creatorName = creator?.displayName || creator?.username || null;
  return {
    ...rule,
    ruleName: String(rule?.summary || rule?.ruleId || ''),
    matchMode: extractMatchMode(rule),
    elementCount: extractElementCount(rule),
    createdByName: creatorName,
  };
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

  const activeRules = buildRuleViews({ sensitiveSnapshot, matrixRules, rulesetHash });
  const drafts = deps?.machineReviewRuleDraftRepo?.listByTenant
    ? await deps.machineReviewRuleDraftRepo.listByTenant({ tenantId })
    : [];
  const allRules = mergeRulesWithDrafts(activeRules, drafts);
  const filteredRules = applyFilters(allRules, query || req?.query || {});
  const creatorIds = Array.from(
    new Set(filteredRules.map((rule) => Number(rule?.createdBy)).filter((id) => Number.isFinite(id)))
  );
  const creators = creatorIds.length && deps?.userRepo?.findMany
    ? await deps.userRepo.findMany({
      where: { tenantId, id: { in: creatorIds } },
      select: { id: true, username: true, displayName: true },
    })
    : [];
  const creatorMap = new Map((creators || []).map((user) => [Number(user.id), user]));
  const items = filteredRules.map((rule) => attachPresentationFields(rule, creatorMap));
  return {
    items,
    activeRuleset: {
      executionRulesetHash: rulesetHash,
      effectiveAt: toIso(sensitiveSnapshot?.publishedAt),
    },
  };
}

export default listMachineReviewRules;
