function firstNonEmpty(...values) {
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];
    if (value == null) continue;
    const text = String(value).trim();
    if (text) return text;
  }
  return null;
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

export default deriveRuleMetaFromHit;
