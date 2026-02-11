import { listMachineReviewRules } from "./listMachineReviewRules.js";

const CACHE_TTL_MS = 30_000;
const indexCache = new Map();

function inferElementKind(elementId, fallback) {
  if (typeof fallback === "string" && fallback.trim()) return String(fallback).toUpperCase();
  const prefix = String(elementId || "").split(":")[0].toUpperCase();
  if (["TERM", "ENTITY", "THEME", "COOCCUR"].includes(prefix)) return prefix;
  return "UNKNOWN";
}

function toElementRecord(raw, role) {
  const row = raw && typeof raw === "object" ? raw : {};
  const elementId = row.elementId ? String(row.elementId) : null;
  return {
    elementId,
    elementKind: inferElementKind(elementId, row.elementKind),
    canonical: row.canonical ? String(row.canonical) : null,
    language: row.language ? String(row.language) : null,
    role,
    aliasesCount: Array.isArray(row.aliases) ? row.aliases.length : null,
  };
}

function addRelation(map, elementId, relation) {
  if (!elementId) return;
  if (!map.has(elementId)) map.set(elementId, []);
  map.get(elementId).push(relation);
}

function buildReferenceIndex(rules) {
  const rulesByElement = new Map();
  const elementsByRule = new Map();

  (Array.isArray(rules) ? rules : []).forEach((rule) => {
    const relationMap = new Map();
    const evidence = rule?.ruleEvidence && typeof rule.ruleEvidence === "object" ? rule.ruleEvidence : {};
    const evidenceElements = evidence?.elements;
    const trackedElements = [];

    if (Array.isArray(evidenceElements)) {
      evidenceElements.forEach((row) => {
        const item = toElementRecord(row, "PRIMARY");
        if (!item.elementId) return;
        trackedElements.push(item);
        addRelation(relationMap, item.elementId, "PRIMARY");
      });
    } else if (evidenceElements && typeof evidenceElements === "object") {
      const anchors = Array.isArray(evidenceElements.anchors) ? evidenceElements.anchors : [];
      const contexts = Array.isArray(evidenceElements.contexts) ? evidenceElements.contexts : [];
      const companions = Array.isArray(evidenceElements.companions) ? evidenceElements.companions : [];
      anchors.forEach((row) => {
        const item = toElementRecord(row, "ANCHOR");
        if (!item.elementId) return;
        trackedElements.push(item);
        addRelation(relationMap, item.elementId, "ANCHOR");
      });
      contexts.forEach((row) => {
        const item = toElementRecord(row, "CONTEXT");
        if (!item.elementId) return;
        trackedElements.push(item);
        addRelation(relationMap, item.elementId, "CONTEXT");
      });
      companions.forEach((row) => {
        const item = toElementRecord(row, "COMPANION");
        if (!item.elementId) return;
        trackedElements.push(item);
        addRelation(relationMap, item.elementId, "COMPANION");
      });
    }

    elementsByRule.set(String(rule.ruleId), trackedElements);

    Array.from(relationMap.entries()).forEach(([elementId, roles]) => {
      if (!rulesByElement.has(elementId)) rulesByElement.set(elementId, []);
      const uniqRoles = Array.from(new Set(roles.filter(Boolean)));
      const relationHint = rule?.ruleType === "MATRIX"
        ? uniqRoles.filter((r) => ["ANCHOR", "CONTEXT", "COMPANION"].includes(r)).join("/") || null
        : null;
      rulesByElement.get(elementId).push({
        ruleId: rule.ruleId,
        ruleType: rule.ruleType,
        ruleTrack: rule.ruleTrack,
        summary: rule.summary,
        ruleStatus: rule.ruleStatus || "ACTIVE",
        isInActiveRuleset: Boolean(rule.isInActiveRuleset),
        hasUnpublishedChanges: Boolean(rule.hasUnpublishedChanges),
        relationHint,
      });
    });
  });

  rulesByElement.forEach((items) => items.sort((a, b) => String(a.ruleId).localeCompare(String(b.ruleId))));
  elementsByRule.forEach((items, key) => {
    const uniq = [];
    const seen = new Set();
    items.forEach((item) => {
      const dedupKey = `${item.elementId || ""}::${item.role}`;
      if (seen.has(dedupKey)) return;
      seen.add(dedupKey);
      uniq.push(item);
    });
    elementsByRule.set(key, uniq);
  });

  return { rulesByElement, elementsByRule };
}

async function getReferenceIndex({ deps, req }) {
  const tenantId = Number(req?.user?.tenantId || 0);
  const cacheKey = Number.isFinite(tenantId) ? String(tenantId) : "tenant:unknown";
  const now = Date.now();
  const cached = indexCache.get(cacheKey);
  if (cached && now - cached.at < CACHE_TTL_MS) return cached.value;

  const listed = await listMachineReviewRules({ deps, req, query: {} });
  const next = buildReferenceIndex(listed?.items || []);
  indexCache.set(cacheKey, { at: now, value: next });
  return next;
}

function normalizePage(raw, fallback = 1) {
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : fallback;
}

function paginate(items, query) {
  const page = normalizePage(query?.page, 1);
  const pageSize = Math.min(50, normalizePage(query?.pageSize, 10));
  const total = items.length;
  const offset = (page - 1) * pageSize;
  return {
    page,
    pageSize,
    total,
    items: items.slice(offset, offset + pageSize),
  };
}

export async function listElementRuleReferences({ deps, req }) {
  const elementId = typeof req?.params?.elementId === "string" ? req.params.elementId.trim() : "";
  if (!elementId) return { status: 400, error: "elementId is required" };
  const index = await getReferenceIndex({ deps, req });
  const matched = index.rulesByElement.get(elementId) || [];
  return paginate(matched, req?.query || {});
}

export async function listRuleElementReferences({ deps, req }) {
  const ruleId = typeof req?.params?.ruleId === "string" ? req.params.ruleId.trim() : "";
  if (!ruleId) return { status: 400, error: "ruleId is required" };
  const index = await getReferenceIndex({ deps, req });
  const matched = index.elementsByRule.get(ruleId) || [];
  return paginate(matched, req?.query || {});
}

