function firstNonEmpty(...values) {
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];
    if (value == null) continue;
    const text = String(value).trim();
    if (text) return text;
  }
  return null;
}

function toUpper(value) {
  const text = firstNonEmpty(value);
  return text ? text.toUpperCase() : null;
}

function resolveListIds(explain = {}) {
  const groupId = firstNonEmpty(
    explain.groupId,
    explain.evidence?.groupId,
    explain.matchedGroups?.[0]?.groupId
  );
  const itemId = firstNonEmpty(
    explain.itemId,
    explain.evidence?.itemId,
    explain.matchedGroups?.[0]?.itemId
  );
  return { groupId: groupId || "", itemId: itemId || "" };
}

export function deriveRuleMetaFromHit(hit) {
  const explain = hit?.explain || {};
  const hitType = String(hit?.type || "").toUpperCase();
  const explicitRuleType = String(explain?.ruleType || "").toUpperCase();

  if (explicitRuleType === "MATRIX") {
    const matrixRuleId = firstNonEmpty(explain.ruleId, explain.evidence?.ruleId);
    return matrixRuleId ? { ruleType: "MATRIX", ruleId: `matrix:${matrixRuleId}` } : { ruleType: "MATRIX", ruleId: null };
  }

  if (explicitRuleType === "ENTITY" || hitType === "ENTITY") {
    const entityId = firstNonEmpty(explain.entityId, explain.evidence?.entityId, hit?.termMain);
    return entityId ? { ruleType: "ENTITY", ruleId: `entity:${entityId}` } : { ruleType: "ENTITY", ruleId: null };
  }

  if (explicitRuleType === "THEME" || hitType === "THEME") {
    const themeId = firstNonEmpty(explain.themeCode, explain.evidence?.themeId, hit?.termMain);
    return themeId ? { ruleType: "THEME", ruleId: `theme:${themeId}` } : { ruleType: "THEME", ruleId: null };
  }

  if (explicitRuleType === "LIST" || hitType === "LIST_SIGNAL") {
    const { groupId, itemId } = resolveListIds(explain);
    return { ruleType: "LIST", ruleId: `list:${groupId}:${itemId}` };
  }

  if (hitType === "SINGLE") {
    const termId = firstNonEmpty(hit?.termId, explain.termId, hit?.termMain);
    return termId ? { ruleType: "TERM", ruleId: `term:${termId}` } : { ruleType: "TERM", ruleId: null };
  }

  if (hitType === "COMPOSITE") {
    if (firstNonEmpty(explain.ruleId)) {
      return { ruleType: "MATRIX", ruleId: `matrix:${firstNonEmpty(explain.ruleId)}` };
    }
    const coocId = firstNonEmpty(explain.ruleId, hit?.termMain);
    return coocId ? { ruleType: "COOC", ruleId: `cooc:${coocId}` } : { ruleType: "COOC", ruleId: null };
  }

  return { ruleType: "UNKNOWN", ruleId: null };
}

function normalizeScope(hit) {
  const segmentIndex = hit?.explain?.segmentIndex ?? hit?.location?.segmentIndex;
  if (segmentIndex != null) return "WINDOW";
  if (hit?.location?.paragraph != null) return "PARAGRAPH";
  if (hit?.location?.chapter != null || hit?.location?.page != null) return "SECTION";
  return "UNKNOWN";
}

function normalizeListType(raw) {
  const value = toUpper(raw);
  if (value === "WHITE" || value === "WHITELIST") return "WHITELIST";
  if (value === "BLACK" || value === "BLACKLIST") return "BLACKLIST";
  return value || null;
}

export function buildRuleEvidenceFromHit(hit) {
  const ruleMeta = deriveRuleMetaFromHit(hit);
  const explain = hit?.explain || {};
  const ruleType = String(ruleMeta?.ruleType || "UNKNOWN").toUpperCase();

  if (ruleType === "LIST") {
    const { groupId } = resolveListIds(explain);
    const listType = normalizeListType(explain.listType);
    const decisionSemantic = listType === "BLACKLIST" ? "DENY" : listType === "WHITELIST" ? "EXEMPT" : null;
    return {
      ruleId: ruleMeta.ruleId,
      ruleType,
      ruleTrack: "AUTHORITATIVE_METADATA",
      semantics: decisionSemantic,
      matchKey: firstNonEmpty(explain.matchKey, hit?.termMain),
      listId: firstNonEmpty(explain.listId, groupId) || null,
      listType,
      decisionSemantic,
      source: "METADATA",
    };
  }

  if (ruleType === "MATRIX") {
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
      ruleId: ruleMeta.ruleId,
      ruleType,
      ruleTrack: "ELEMENT_BASED",
      semantics: explain.ruleName ?? null,
      scope: normalizeScope(hit),
      elements: {
        anchors,
        contexts,
      },
      legacyElements: {
        anchors: anchors.map((item) => item.canonical),
        contexts: contexts.map((item) => item.canonical),
      },
      relation: "CO_OCCURRENCE",
      conditions: {
        slop: explain.slop ?? null,
        order: "ANY",
        window: normalizeScope(hit),
      },
    };
  }

  if (["TERM", "ENTITY", "THEME", "COOC"].includes(ruleType)) {
    const firstCanonical = firstNonEmpty(hit?.termMain, hit?.explain?.evidence?.entityId, hit?.explain?.evidence?.themeId);
    const primaryRef = toElementRefFromHitTerm({
      elementKind: ruleType === "COOC" ? "COOCCUR" : ruleType,
      elementId: hit?.termId
        ?? explain?.termId
        ?? explain?.entityId
        ?? explain?.evidence?.entityId
        ?? explain?.themeId
        ?? explain?.evidence?.themeId
        ?? null,
      canonical: firstCanonical,
      language: explain?.evidence?.language ?? explain?.language ?? hit?.language ?? null,
      fallbackId: ruleMeta?.ruleId ? String(ruleMeta.ruleId).split(":").slice(1).join(":") : null,
    });
    return {
      ruleId: ruleMeta.ruleId,
      ruleType,
      ruleTrack: "ELEMENT_BASED",
      semantics: explain.ruleName ?? null,
      scope: normalizeScope(hit),
      elements: primaryRef ? [primaryRef] : [],
      legacyElements: [firstCanonical].filter(Boolean),
      relation: "NONE",
      conditions: null,
    };
  }

  return {
    ruleId: ruleMeta.ruleId,
    ruleType,
    ruleTrack: "ELEMENT_BASED",
    semantics: null,
    scope: normalizeScope(hit),
    elements: [],
    relation: "NONE",
    conditions: null,
  };
}

export default deriveRuleMetaFromHit;
import { toElementRefFromHitTerm } from "./elementRef.js";
