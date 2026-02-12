function uniq(arr) {
  return Array.from(new Set((Array.isArray(arr) ? arr : []).filter(Boolean)));
}

function normalizeArray(value) {
  if (Array.isArray(value)) return value;
  return [];
}

function profileKey(type, id) {
  return `${type}:${id}`;
}

export function buildElementProfiles(elements = {}) {
  const profiles = [];
  const pushProfile = (type, item = {}) => {
    if (item == null || item.id == null) return;
    profiles.push({
      elementId: String(item.id),
      elementType: type,
      key: profileKey(type, item.id),
      dimension: item.dimension || null,
      level: item.level || null,
      enabled: item.enabled !== false,
      tags: normalizeArray(item.tags),
      groups: uniq([item.groupId, item.collectionId, ...(normalizeArray(item.groups))].map((x) => (x == null ? null : String(x)))),
      aliases: normalizeArray(item.aliases),
      variants: normalizeArray(item.variants),
      synonyms: normalizeArray(item.synonyms),
      raw: item,
    });
  };

  normalizeArray(elements.terms).forEach((item) => pushProfile('term', item));
  normalizeArray(elements.entities).forEach((item) => pushProfile('entity', item));
  normalizeArray(elements.themes).forEach((item) => pushProfile('theme', item));
  normalizeArray(elements.cooccurrences).forEach((item) => pushProfile('cooccurrence', item));
  const listItems = Array.isArray(elements?.lists?.items) ? elements.lists.items : [];
  listItems.forEach((item) => pushProfile('list', item));
  return profiles;
}

function parseTermQuery(rule) {
  const payload = rule?.payload && typeof rule.payload === 'object' ? rule.payload : {};
  return {
    dimension: payload.dimension1 || rule.dimension || null,
    level: payload.level || null,
    enabled: payload.enabled == null ? true : Boolean(payload.enabled),
    elementType: payload.elementType || null,
  };
}

export function buildRuleSelector(rule = {}) {
  const payload = rule?.payload && typeof rule.payload === 'object' ? rule.payload : {};
  const selector = payload?.selector && typeof payload.selector === 'object' ? payload.selector : null;
  if (selector?.type === 'EXPLICIT_LIST') {
    return { selectorType: 'EXPLICIT_LIST', elementIds: normalizeArray(selector.ids).map((id) => String(id)) };
  }
  if (selector?.type === 'GROUP') {
    return { selectorType: 'GROUP', groupIds: normalizeArray(selector.ids).map((id) => String(id)) };
  }
  if (selector?.type === 'TAG') {
    return { selectorType: 'TAG', tags: normalizeArray(selector.ids).map((id) => String(id)) };
  }
  if (selector?.type === 'TERM_QUERY') {
    return { selectorType: 'TERM_QUERY', query: selector.query && typeof selector.query === 'object' ? selector.query : parseTermQuery(rule) };
  }

  if (String(process.env.RULE_SELECTOR_COMPAT_MODE || '1') !== '0') {
    if (Array.isArray(payload.elementIds) && payload.elementIds.length > 0) {
      return { selectorType: 'EXPLICIT_LIST', elementIds: payload.elementIds.map((id) => String(id)) };
    }
    if (payload.groupId || payload.collectionId) {
      return { selectorType: 'GROUP', groupIds: uniq([payload.groupId, payload.collectionId].map((x) => (x == null ? null : String(x)))) };
    }
    if (payload.tag || payload.tags) {
      return { selectorType: 'TAG', tags: uniq([payload.tag, ...(normalizeArray(payload.tags))].map((x) => String(x))) };
    }
  }
  if (rule.ruleType === 'TERM' && rule.refElementId) {
    return { selectorType: 'EXPLICIT_LIST', elementIds: [String(rule.refElementId)] };
  }
  return { selectorType: 'TERM_QUERY', query: parseTermQuery(rule) };
}

export function selectorMatchesElement(selector = {}, profile = {}) {
  if (!selector || !profile) return { matched: false, reason: 'EMPTY' };
  if (selector.selectorType === 'EXPLICIT_LIST') {
    const ids = normalizeArray(selector.elementIds);
    const matched = ids.includes(profile.elementId) || ids.includes(profile.key) || ids.includes(String(profile.raw?.term || ''));
    return { matched, reason: matched ? 'EXPLICIT_LIST' : 'EXPLICIT_LIST_MISS' };
  }
  if (selector.selectorType === 'GROUP') {
    const groupIds = normalizeArray(selector.groupIds);
    const matched = groupIds.some((id) => profile.groups.includes(String(id)));
    return { matched, reason: matched ? 'GROUP' : 'GROUP_MISS' };
  }
  if (selector.selectorType === 'TAG') {
    const tags = normalizeArray(selector.tags).map(String);
    const profileTags = normalizeArray(profile.tags).map(String);
    const matched = tags.some((tag) => profileTags.includes(tag));
    return { matched, reason: matched ? 'TAG' : 'TAG_MISS' };
  }

  const query = selector.query || {};
  if (query.elementType && String(query.elementType).toLowerCase() !== String(profile.elementType)) {
    return { matched: false, reason: 'TYPE_MISS' };
  }
  if (query.dimension && String(query.dimension) !== String(profile.dimension || '')) {
    return { matched: false, reason: 'DIMENSION_MISS' };
  }
  if (query.level && String(query.level) !== String(profile.level || '')) {
    return { matched: false, reason: 'LEVEL_MISS' };
  }
  if (query.enabled != null && Boolean(query.enabled) !== Boolean(profile.enabled)) {
    return { matched: false, reason: 'ENABLED_MISS' };
  }
  return { matched: true, reason: 'TERM_QUERY' };
}

function indexByRuleId(rules = []) {
  const map = new Map();
  rules.forEach((rule) => {
    if (!rule?.ruleId) return;
    const selector = buildRuleSelector(rule);
    map.set(String(rule.ruleId), {
      ...rule,
      selector,
      selectorType: selector.selectorType,
    });
  });
  return map;
}

function elementSnapshotSignature(profile = {}) {
  return JSON.stringify({
    dimension: profile.dimension || null,
    level: profile.level || null,
    enabled: profile.enabled !== false,
    tags: uniq(profile.tags || []),
    groups: uniq(profile.groups || []),
    aliases: uniq(profile.aliases || []),
    variants: uniq(profile.variants || []),
    synonyms: uniq(profile.synonyms || []),
  });
}

function buildCoverageMap(rulesMap, profiles = []) {
  const coverage = new Map();
  for (const [ruleId, rule] of rulesMap.entries()) {
    const matched = [];
    profiles.forEach((profile) => {
      const result = selectorMatchesElement(rule.selector, profile);
      if (result.matched) {
        matched.push({ key: profile.key, reason: result.reason, elementId: profile.elementId, elementType: profile.elementType });
      }
    });
    coverage.set(ruleId, matched);
  }
  return coverage;
}

export function buildImpactReport({ previousBundlePayload, nextBundlePayload }) {
  const prevProfiles = buildElementProfiles(previousBundlePayload?.elements || {});
  const nextProfiles = buildElementProfiles(nextBundlePayload?.elements || {});
  const prevProfileMap = new Map(prevProfiles.map((p) => [p.key, p]));
  const nextProfileMap = new Map(nextProfiles.map((p) => [p.key, p]));

  const changedElements = [];
  const allElementKeys = uniq([...prevProfileMap.keys(), ...nextProfileMap.keys()]);
  allElementKeys.forEach((key) => {
    const prev = prevProfileMap.get(key);
    const next = nextProfileMap.get(key);
    if (!prev && next) changedElements.push({ key, elementId: next.elementId, elementType: next.elementType, changeType: 'ADDED' });
    else if (prev && !next) changedElements.push({ key, elementId: prev.elementId, elementType: prev.elementType, changeType: 'REMOVED' });
    else if (prev && next && elementSnapshotSignature(prev) !== elementSnapshotSignature(next)) {
      changedElements.push({ key, elementId: next.elementId, elementType: next.elementType, changeType: 'UPDATED' });
    }
  });

  const prevRulesMap = indexByRuleId(previousBundlePayload?.rules || []);
  const nextRulesMap = indexByRuleId(nextBundlePayload?.rules || []);
  const allRuleIds = uniq([...prevRulesMap.keys(), ...nextRulesMap.keys()]);

  const prevCoverageMap = buildCoverageMap(prevRulesMap, prevProfiles);
  const nextCoverageMap = buildCoverageMap(nextRulesMap, nextProfiles);

  const rulesImpacted = [];
  const changedRules = [];

  allRuleIds.forEach((ruleId) => {
    const prevRule = prevRulesMap.get(ruleId);
    const nextRule = nextRulesMap.get(ruleId);
    const prevCovered = prevCoverageMap.get(ruleId) || [];
    const nextCovered = nextCoverageMap.get(ruleId) || [];
    const prevSet = new Set(prevCovered.map((x) => x.key));
    const nextSet = new Set(nextCovered.map((x) => x.key));

    const selectorChanged = JSON.stringify(prevRule?.selector || null) !== JSON.stringify(nextRule?.selector || null);
    const semanticsChanged = JSON.stringify({
      matchMode: prevRule?.matchMode || null,
      distance: prevRule?.distance ?? null,
      distanceUnit: prevRule?.distanceUnit || null,
      action: prevRule?.action || null,
    }) !== JSON.stringify({
      matchMode: nextRule?.matchMode || null,
      distance: nextRule?.distance ?? null,
      distanceUnit: nextRule?.distanceUnit || null,
      action: nextRule?.action || null,
    });

    if (!prevRule || !nextRule || selectorChanged || semanticsChanged) {
      changedRules.push(ruleId);
    }

    const expanded = [...nextSet].filter((x) => !prevSet.has(x));
    const shrunk = [...prevSet].filter((x) => !nextSet.has(x));
    let impactType = 'NO_EFFECT';
    if (expanded.length > 0) impactType = 'INPUT_EXPANDED';
    else if (shrunk.length > 0) impactType = 'INPUT_SHRUNK';
    else if (!prevRule || !nextRule || selectorChanged || semanticsChanged) impactType = 'MATCH_CHANGED';

    rulesImpacted.push({
      ruleId,
      impactType,
      details: {
        selectorType: nextRule?.selectorType || prevRule?.selectorType || null,
        previousCoveredCount: prevCovered.length,
        nextCoveredCount: nextCovered.length,
        expandedElements: expanded,
        shrunkElements: shrunk,
        selectorChanged,
        semanticsChanged,
      },
    });
  });

  const rulesCoveredByChangedElements = changedElements.map((changed) => {
    const covered = [];
    const reasons = [];
    for (const [ruleId, matches] of nextCoverageMap.entries()) {
      const found = matches.find((m) => m.key === changed.key);
      if (found) {
        covered.push(ruleId);
        reasons.push(found.reason);
      }
    }
    return {
      elementId: changed.elementId,
      elementType: changed.elementType,
      changeType: changed.changeType,
      coveredRuleIds: covered,
      coverageReason: reasons,
    };
  });

  const noOp = changedElements.length === 0 && changedRules.length === 0;

  return {
    noOp,
    changedElements,
    changedRules,
    rulesCoveredByChangedElements,
    rulesImpacted,
    summary: {
      changedElementCount: changedElements.length,
      changedRuleCount: changedRules.length,
      impactedRuleCount: rulesImpacted.filter((item) => item.impactType !== 'NO_EFFECT').length,
      uncoveredChangedElementCount: rulesCoveredByChangedElements.filter((item) => item.coveredRuleIds.length === 0).length,
    },
    selectors: Array.from(nextRulesMap.values()).map((rule) => ({
      ruleId: rule.ruleId,
      ruleType: rule.ruleType,
      selectorType: rule.selectorType,
      selector: rule.selector,
      matchMode: rule.matchMode,
      distance: rule.distance,
      distanceUnit: rule.distanceUnit,
      action: rule.action,
      dimension: rule.dimension || null,
    })),
  };
}

export default {
  buildRuleSelector,
  buildElementProfiles,
  selectorMatchesElement,
  buildImpactReport,
};
