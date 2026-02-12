import crypto from 'crypto';
import { stableStringify } from '../../../domain/machineReview/scanCore.js';
import { buildImpactReport, buildRuleSelector } from './coverageImpact.js';

function parseJsonArray(value) {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parseRuleRef(value) {
  const raw = String(value || '').trim();
  if (!raw) return { kind: null, id: null, raw: null };
  const [kindRaw, idRaw] = raw.split(':');
  const kind = String(kindRaw || '').trim().toUpperCase();
  const id = Number(idRaw);
  return {
    kind,
    id: Number.isFinite(id) ? id : null,
    raw,
  };
}

function normalizeRuleType(type) {
  const upper = String(type || '').trim().toUpperCase();
  return ['TERM', 'MATRIX', 'ENTITY', 'THEME', 'LIST'].includes(upper) ? upper : null;
}

function buildRuleShape(draft) {
  const payload = draft.payloadJson && typeof draft.payloadJson === 'object' ? draft.payloadJson : {};
  const ruleType = normalizeRuleType(draft.ruleType);
  if (!ruleType) {
    return { invalid: { ruleId: draft.id, reason: 'UNSUPPORTED_RULE_TYPE', ruleType: draft.ruleType }, rule: null };
  }

  const rule = {
    ruleId: String(draft.id),
    ruleType,
    matchMode: 'WORD',
    distance: null,
    distanceUnit: 'CHAR',
    action: 'ALERT',
    dimension: payload.dimension1 || null,
    payload,
  };

  if (ruleType === 'TERM') {
    rule.matchMode = String(payload.matchMode || 'WORD').toUpperCase();
    rule.distance = payload.distance == null ? null : Number(payload.distance);
    rule.action = String(payload.action || 'ALERT').toUpperCase();
    const selector = payload?.selector && typeof payload.selector === 'object' ? payload.selector : null;
    const selectorIds = Array.isArray(selector?.ids) ? selector.ids : [];
    rule.refElementId = selector?.type === 'EXPLICIT_LIST' && selectorIds.length > 0
      ? String(selectorIds[0])
      : (payload.elementId ? String(payload.elementId) : null);
    rule.refCanonical = payload.canonical ? String(payload.canonical).trim() : null;
  } else if (ruleType === 'MATRIX') {
    rule.matchMode = String(payload.matchMode || (String(payload.order || '').toUpperCase() === 'ORDERED' ? 'ORDERED_DISTANCE' : 'UNORDERED_DISTANCE')).toUpperCase();
    rule.distance = Number.isFinite(Number(payload.slop)) ? Number(payload.slop) : 30;
    rule.distanceUnit = String(payload.window || 'CHAR').toUpperCase();
    rule.action = String(payload.action || 'ALERT').toUpperCase();
    rule.anchors = Array.isArray(payload.anchors) ? payload.anchors : [];
    rule.contexts = Array.isArray(payload.contexts) ? payload.contexts : [];
  } else if (ruleType === 'LIST') {
    rule.matchMode = 'EXACT';
    rule.distance = 0;
    rule.distanceUnit = 'EXACT';
    const listType = String(payload.listType || '').toUpperCase();
    rule.action = listType === 'ALLOWLIST' ? 'EXEMPT' : 'DENY';
    rule.dimension = payload.dimension1 || 'LIST';
    rule.matchKey = payload.matchKey ? String(payload.matchKey).trim() : null;
  } else {
    rule.matchMode = String(payload.matchMode || 'WORD').toUpperCase();
    rule.action = String(payload.action || 'ALERT').toUpperCase();
  }

  if (!rule.matchMode) {
    return { invalid: { ruleId: draft.id, reason: 'MISSING_MATCH_MODE' }, rule: null };
  }
  if (!rule.action) {
    return { invalid: { ruleId: draft.id, reason: 'MISSING_ACTION' }, rule: null };
  }

  return { invalid: null, rule };
}

function toTerm(term) {
  return {
    id: term.id,
    term: term.term,
    language: term.language || 'EN',
    aliases: parseJsonArray(term.aliasesJson),
    variants: parseJsonArray(term.variantsJson),
    synonyms: parseJsonArray(term.synonymsJson),
    dimension: term.dimension,
    reasonCode: term.reasonCode || null,
    level: term.level,
    enabled: term.enabled !== false,
  };
}

function toEntity(item) {
  return {
    id: item.id,
    type: item.type,
    name: item.name,
    aliases: parseJsonArray(item.aliasesJson),
    dimension: item.dimension,
    reasonCode: item.reasonCode || null,
    level: item.level,
    enabled: item.enabled !== false,
  };
}

function toTheme(item) {
  return {
    id: item.id,
    code: item.code,
    name: item.name,
    aliases: parseJsonArray(item.aliasesJson),
    variants: parseJsonArray(item.variantsJson),
    synonyms: parseJsonArray(item.synonymsJson),
    dimension: item.dimension,
    reasonCode: item.reasonCode || null,
    level: item.level,
    enabled: item.enabled !== false,
  };
}

export async function buildRuleBundlePayload({ deps, tenantId }) {
  const [termsRows, cooccurrenceRows, entityRows, themeRows, listGroupsRows, listItemsRows, drafts, termTagsRows, termGroupsRows, entityTagsRows, entityGroupsRows, themeTagsRows, themeGroupsRows, cooccurrenceTagsRows, cooccurrenceGroupsRows, enabledTagsRows, enabledGroupsRows] = await Promise.all([
    deps.prisma.sensitiveLibraryTerm.findMany({ where: { tenantId: Number(tenantId), enabled: true } }),
    deps.prisma.sensitiveLibraryCooccurrence.findMany({ where: { tenantId: Number(tenantId), enabled: true } }),
    deps.prisma.sensitiveEntity.findMany({ where: { tenantId: Number(tenantId), enabled: true } }),
    deps.prisma.sensitiveTheme.findMany({ where: { tenantId: Number(tenantId), enabled: true } }),
    deps.prisma.sensitiveListGroup.findMany({ where: { tenantId: Number(tenantId), enabled: true } }),
    deps.prisma.sensitiveListItem.findMany({ where: { tenantId: Number(tenantId), enabled: true } }),
    deps.machineReviewRuleDraftRepo.listByTenant({ tenantId: Number(tenantId) }),
    deps.prisma.sensitiveTermTag.findMany({ where: { tenantId: Number(tenantId) } }),
    deps.prisma.sensitiveTermGroup.findMany({ where: { tenantId: Number(tenantId) } }),
    deps.prisma.sensitiveEntityTag.findMany({ where: { tenantId: Number(tenantId) } }),
    deps.prisma.sensitiveEntityGroup.findMany({ where: { tenantId: Number(tenantId) } }),
    deps.prisma.sensitiveThemeTag.findMany({ where: { tenantId: Number(tenantId) } }),
    deps.prisma.sensitiveThemeGroup.findMany({ where: { tenantId: Number(tenantId) } }),
    deps.prisma.sensitiveCooccurrenceTag.findMany({ where: { tenantId: Number(tenantId) } }),
    deps.prisma.sensitiveCooccurrenceGroup.findMany({ where: { tenantId: Number(tenantId) } }),
    deps.prisma.sensitiveTag.findMany({ where: { tenantId: Number(tenantId), status: "ENABLED" }, select: { id: true } }),
    deps.prisma.sensitiveGroup.findMany({ where: { tenantId: Number(tenantId), status: "ENABLED" }, select: { id: true } }),
  ]);



  const mapBindings = (rows, idKey, valueKey) => {
    const map = new Map();
    (rows || []).forEach((row) => {
      const id = Number(row?.[idKey]);
      if (!Number.isFinite(id)) return;
      if (!map.has(id)) map.set(id, []);
      map.get(id).push(String(row?.[valueKey] || ''));
    });
    return map;
  };
  const termTagMap = mapBindings(termTagsRows, 'termId', 'tagId');
  const termGroupMap = mapBindings(termGroupsRows, 'termId', 'groupId');
  const entityTagMap = mapBindings(entityTagsRows, 'entityId', 'tagId');
  const entityGroupMap = mapBindings(entityGroupsRows, 'entityId', 'groupId');
  const themeTagMap = mapBindings(themeTagsRows, 'themeId', 'tagId');
  const themeGroupMap = mapBindings(themeGroupsRows, 'themeId', 'groupId');
  const coTagMap = mapBindings(cooccurrenceTagsRows, 'cooccurrenceId', 'tagId');
  const coGroupMap = mapBindings(cooccurrenceGroupsRows, 'cooccurrenceId', 'groupId');
  const enabledTagIds = new Set((enabledTagsRows || []).map((row) => String(row.id)));
  const enabledGroupIds = new Set((enabledGroupsRows || []).map((row) => String(row.id)));

  const terms = termsRows.map((row) => ({ ...toTerm(row), tags: termTagMap.get(Number(row.id)) || [], groups: termGroupMap.get(Number(row.id)) || [] }));
  const cooccurrences = cooccurrenceRows.map((item) => ({
    id: item.id,
    anchor: item.anchor,
    companions: parseJsonArray(item.companionsJson),
    slop: item.slop,
    level: item.level,
    enabled: item.enabled !== false,
    order: String(item.order || 'ANY').toUpperCase(),
    tags: coTagMap.get(Number(item.id)) || [],
    groups: coGroupMap.get(Number(item.id)) || [],
  }));
  const entities = entityRows.map((row) => ({ ...toEntity(row), tags: entityTagMap.get(Number(row.id)) || [], groups: entityGroupMap.get(Number(row.id)) || [] }));
  const themes = themeRows.map((row) => ({ ...toTheme(row), tags: themeTagMap.get(Number(row.id)) || [], groups: themeGroupMap.get(Number(row.id)) || [] }));
  const listGroups = listGroupsRows.map((group) => ({ id: group.id, name: group.name, listType: group.listType, enabled: group.enabled !== false }));
  const listItems = listItemsRows.map((item) => ({
    id: item.id,
    groupId: item.groupId,
    matchType: item.matchType,
    matchValue: item.matchValue,
    reason: item.reason || null,
    enabled: item.enabled !== false,
  }));

  const termIdSet = new Set(terms.map((item) => Number(item.id)));
  const termCanonicalSet = new Set(terms.map((item) => String(item.term || '').trim()).filter(Boolean));
  const listMatchSet = new Set(listItems.map((item) => String(item.matchValue || '').trim()).filter(Boolean));

  const validation = {
    missingRefs: [],
    invalidRules: [],
    disabledTargets: [],
  };

  const executableRules = [];
  for (const draft of Array.isArray(drafts) ? drafts : []) {
    if (String(draft.status || '').toUpperCase() === 'DISABLED') continue;
    const { invalid, rule } = buildRuleShape(draft);
    if (invalid) {
      validation.invalidRules.push(invalid);
      continue;
    }

    if (rule.ruleType === 'TERM' && rule.refElementId) {
      const ref = parseRuleRef(rule.refElementId);
      if (ref.kind !== 'TERM' || !ref.id || !termIdSet.has(ref.id)) {
        validation.missingRefs.push({ ruleId: rule.ruleId, refType: 'TERM', ref: rule.refElementId });
      }
    }
    if (rule.ruleType === 'TERM' && !rule.refElementId && rule.refCanonical && !termCanonicalSet.has(rule.refCanonical)) {
      validation.missingRefs.push({ ruleId: rule.ruleId, refType: 'TERM_CANONICAL', ref: rule.refCanonical });
    }
    if (rule.ruleType === 'MATRIX') {
      const allRefs = [...(Array.isArray(rule.anchors) ? rule.anchors : []), ...(Array.isArray(rule.contexts) ? rule.contexts : [])];
      allRefs.forEach((entry, index) => {
        const elementId = entry?.elementId ? String(entry.elementId) : null;
        const canonical = entry?.canonical ? String(entry.canonical).trim() : null;
        if (elementId) {
          const ref = parseRuleRef(elementId);
          if (ref.kind !== 'TERM' || !ref.id || !termIdSet.has(ref.id)) {
            validation.missingRefs.push({ ruleId: rule.ruleId, refType: 'MATRIX_TERM', ref: elementId, index });
          }
        } else if (canonical && !termCanonicalSet.has(canonical)) {
          validation.missingRefs.push({ ruleId: rule.ruleId, refType: 'MATRIX_CANONICAL', ref: canonical, index });
        }
      });
    }
    if (rule.ruleType === 'LIST' && rule.matchKey && !listMatchSet.has(rule.matchKey)) {
      validation.missingRefs.push({ ruleId: rule.ruleId, refType: 'LIST_MATCH_KEY', ref: rule.matchKey });
    }

    const selector = buildRuleSelector(rule);
    if (selector.selectorType === "TAG") {
      const invalid = (selector.tags || []).filter((id) => !enabledTagIds.has(String(id)));
      if (invalid.length > 0) validation.missingRefs.push({ ruleId: rule.ruleId, refType: "TAG", ref: invalid });
    }
    if (selector.selectorType === "GROUP") {
      const invalid = (selector.groupIds || []).filter((id) => !enabledGroupIds.has(String(id)));
      if (invalid.length > 0) validation.missingRefs.push({ ruleId: rule.ruleId, refType: "GROUP", ref: invalid });
    }

    executableRules.push(rule);
  }

  const includedCounts = {
    terms: terms.length,
    entities: entities.length,
    themes: themes.length,
    lists: listItems.length,
    cooccurrences: cooccurrences.length,
    rules: executableRules.length,
  };

  const rulesWithSelectors = executableRules.map((rule) => { const selector = buildRuleSelector(rule); return { ...rule, selector, selectorType: selector.selectorType }; });

  const payload = {
    elements: {
      terms,
      cooccurrences,
      entities,
      themes,
      lists: { groups: listGroups, items: listItems },
    },
    rules: rulesWithSelectors,
    meta: {
      buildTime: new Date().toISOString(),
      schemaVersion: 'rule-bundle.v1',
      counts: {
        ...includedCounts,
        listGroups: listGroups.length,
        listItems: listItems.length,
      },
    },
  };

  const fingerprint = crypto.createHash('sha256').update(stableStringify(payload)).digest('hex');

  const previousActive = deps.ruleBundleRepo?.findActive ? await deps.ruleBundleRepo.findActive({ tenantId: Number(tenantId) }) : null;
  const impactReport = buildImpactReport({
    previousBundlePayload: previousActive?.payloadJson || null,
    nextBundlePayload: payload,
  });

  return {
    payload,
    fingerprint,
    counts: payload.meta.counts,
    publishReport: {
      includedCounts,
      validation,
      noOp: impactReport.noOp,
      impactSummary: impactReport.summary,
    },
    impactReport,
  };
}

export default buildRuleBundlePayload;
