function uniq(values = []) {
  return Array.from(new Set((Array.isArray(values) ? values : []).map((v) => String(v || '').trim()).filter(Boolean)));
}

function hasCompatMode() {
  return String(process.env.RULE_SELECTOR_COMPAT_MODE || '1').trim() !== '0';
}

function normalizeSelectorObject(selector = {}) {
  const typeRaw = String(selector?.type || selector?.selectorType || '').toUpperCase();
  const idsRaw = Array.isArray(selector?.ids)
    ? selector.ids
    : Array.isArray(selector?.elementIds)
      ? selector.elementIds
      : Array.isArray(selector?.tagIds)
        ? selector.tagIds
        : Array.isArray(selector?.groupIds)
          ? selector.groupIds
          : Array.isArray(selector?.tags)
            ? selector.tags
            : [];
  const ids = uniq(idsRaw);
  const query = selector?.query && typeof selector.query === 'object' ? selector.query : {};

  if (typeRaw === 'EXPLICIT_LIST') return { type: 'EXPLICIT_LIST', ids, query: {} };
  if (typeRaw === 'TAG') return { type: 'TAG', ids, query: {} };
  if (typeRaw === 'GROUP') return { type: 'GROUP', ids, query: {} };
  return { type: 'TERM_QUERY', ids: [], query };
}

function collectLegacySelectorData(payload = {}, side = 'single') {
  const suffix = side === 'left' ? 'left' : side === 'right' ? 'right' : '';
  const by = (name) => (suffix ? payload[`${suffix}${name[0].toUpperCase()}${name.slice(1)}`] : payload[name]);

  const explicit = uniq([
    ...(Array.isArray(by('elementIds')) ? by('elementIds') : []),
    ...(Array.isArray(by('termIds')) ? by('termIds') : []),
    ...(Array.isArray(by('explicitIds')) ? by('explicitIds') : []),
    by('elementId'),
  ]);
  const tagIds = uniq([
    ...(Array.isArray(by('tagIds')) ? by('tagIds') : []),
    ...(Array.isArray(by('tags')) ? by('tags') : []),
    by('tagId'),
    by('tag'),
  ]);
  const groupIds = uniq([
    ...(Array.isArray(by('groupIds')) ? by('groupIds') : []),
    ...(Array.isArray(by('collectionIds')) ? by('collectionIds') : []),
    by('groupId'),
    by('collectionId'),
  ]);

  return { explicit, tagIds, groupIds };
}

function pickSelectorFromLegacy(payload = {}, ruleType = 'TERM', side = 'single') {
  const { explicit, tagIds, groupIds } = collectLegacySelectorData(payload, side);
  const query = {
    enabled: payload?.enabled == null ? true : Boolean(payload.enabled),
    ...(payload?.dimension1 ? { dimension: String(payload.dimension1) } : {}),
    ...(payload?.level ? { level: String(payload.level).toUpperCase() } : {}),
    ...(payload?.elementType ? { elementType: String(payload.elementType) } : {}),
  };

  const populatedKinds = [
    explicit.length > 0 ? 'EXPLICIT_LIST' : null,
    tagIds.length > 0 ? 'TAG' : null,
    groupIds.length > 0 ? 'GROUP' : null,
  ].filter(Boolean);

  const problems = [];
  if (populatedKinds.length > 1) {
    problems.push(`selector conflict: multiple legacy selector kinds: ${populatedKinds.join(',')}`);
  }

  if (populatedKinds[0] === 'EXPLICIT_LIST') return { selector: { type: 'EXPLICIT_LIST', ids: explicit, query: {} }, problems, source: 'legacy.explicit' };
  if (populatedKinds[0] === 'TAG') return { selector: { type: 'TAG', ids: tagIds, query: {} }, problems, source: 'legacy.tag' };
  if (populatedKinds[0] === 'GROUP') return { selector: { type: 'GROUP', ids: groupIds, query: {} }, problems, source: 'legacy.group' };

  if (String(ruleType || '').toUpperCase() === 'TERM') {
    return { selector: { type: 'TERM_QUERY', ids: [], query }, problems, source: 'default.term_query' };
  }
  return { selector: { type: 'TERM_QUERY', ids: [], query: {} }, problems, source: 'default.empty' };
}

function cleanLegacySelectorFields(payload = {}, side = 'single') {
  const next = { ...payload };
  const fields = side === 'single'
    ? ['tag', 'tags', 'tagId', 'tagIds', 'groupId', 'groupIds', 'collectionId', 'collectionIds', 'elementId', 'elementIds', 'termIds', 'explicitIds']
    : [`${side}Tag`, `${side}Tags`, `${side}TagId`, `${side}TagIds`, `${side}GroupId`, `${side}GroupIds`, `${side}CollectionId`, `${side}CollectionIds`, `${side}ElementId`, `${side}ElementIds`, `${side}TermIds`, `${side}ExplicitIds`];
  fields.forEach((field) => { if (field in next) delete next[field]; });
  return next;
}

export function normalizeRuleDraftSelector(payloadJson = {}, ruleType = 'TERM') {
  const payload = payloadJson && typeof payloadJson === 'object' ? { ...payloadJson } : {};
  const changes = [];
  const problems = [];
  const upperRuleType = String(ruleType || 'TERM').toUpperCase();

  if (upperRuleType === 'MATRIX' || upperRuleType === 'COOC' || upperRuleType === 'COOCCURRENCE') {
    const leftExisting = payload.leftSelector && typeof payload.leftSelector === 'object' ? normalizeSelectorObject(payload.leftSelector) : null;
    const rightExisting = payload.rightSelector && typeof payload.rightSelector === 'object' ? normalizeSelectorObject(payload.rightSelector) : null;
    const left = leftExisting || pickSelectorFromLegacy(payload, upperRuleType, 'left');
    const right = rightExisting || pickSelectorFromLegacy(payload, upperRuleType, 'right');

    const leftSelector = leftExisting || left.selector;
    const rightSelector = rightExisting || right.selector;
    const problemList = [...(left.problems || []), ...(right.problems || [])];
    problems.push(...problemList);
    if (!leftExisting) changes.push(`leftSelector <- ${left.source}`);
    if (!rightExisting) changes.push(`rightSelector <- ${right.source}`);

    let normalizedPayload = { ...payload, leftSelector, rightSelector };
    normalizedPayload = cleanLegacySelectorFields(normalizedPayload, 'left');
    normalizedPayload = cleanLegacySelectorFields(normalizedPayload, 'right');
    return {
      normalizedPayload,
      changes,
      problems,
      needsManualFix: problems.length > 0,
      compatHit: (!leftExisting || !rightExisting) && hasCompatMode(),
    };
  }

  const existingSelector = payload.selector && typeof payload.selector === 'object' ? normalizeSelectorObject(payload.selector) : null;
  const legacy = pickSelectorFromLegacy(payload, upperRuleType, 'single');
  if (legacy.problems?.length) problems.push(...legacy.problems);
  const selector = existingSelector || legacy.selector;

  if (!existingSelector) {
    changes.push(`selector <- ${legacy.source}`);
  }

  let normalizedPayload = { ...payload, selector };
  normalizedPayload = cleanLegacySelectorFields(normalizedPayload, 'single');
  return {
    normalizedPayload,
    changes,
    problems,
    needsManualFix: problems.length > 0,
    compatHit: !existingSelector && hasCompatMode(),
  };
}

export function selectorToLegacyCompat(selector = {}) {
  const normalized = normalizeSelectorObject(selector);
  if (normalized.type === 'EXPLICIT_LIST') return { selectorType: 'EXPLICIT_LIST', elementIds: normalized.ids };
  if (normalized.type === 'TAG') return { selectorType: 'TAG', tags: normalized.ids };
  if (normalized.type === 'GROUP') return { selectorType: 'GROUP', groupIds: normalized.ids };
  return { selectorType: 'TERM_QUERY', query: normalized.query || {} };
}

export default normalizeRuleDraftSelector;
