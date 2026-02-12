import { normalizeRuleDraftSelector } from './selectorNormalization.js';

function uniq(values = []) {
  return Array.from(new Set(values.map((v) => String(v || '').trim()).filter(Boolean)));
}

function normalizeIdFromRef(ref) {
  const raw = String(ref || '').trim();
  if (!raw) return null;
  if (raw.includes(':')) {
    const [, idPart] = raw.split(':', 2);
    const parsed = Number(idPart);
    return Number.isFinite(parsed) ? parsed : null;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeTypeFromRef(ref, fallbackRuleType = 'TERM') {
  const raw = String(ref || '').trim();
  if (!raw.includes(':')) return String(fallbackRuleType || 'TERM').toUpperCase();
  const [prefix] = raw.split(':', 1);
  const upper = String(prefix || '').toUpperCase();
  if (upper === 'TERM') return 'TERM';
  if (upper === 'ENTITY') return 'ENTITY';
  if (upper === 'THEME') return 'THEME';
  if (upper === 'COOCCURRENCE' || upper === 'COOC') return 'COOCCURRENCE';
  return String(fallbackRuleType || 'TERM').toUpperCase();
}

function collectElementRefs(payloadJson = {}, ruleType = 'TERM') {
  const normalized = normalizeRuleDraftSelector(payloadJson, ruleType);
  const selector = normalized.normalizedPayload?.selector;
  const leftSelector = normalized.normalizedPayload?.leftSelector;
  const rightSelector = normalized.normalizedPayload?.rightSelector;
  const refs = [];
  if (selector?.type === 'EXPLICIT_LIST' && Array.isArray(selector?.ids)) refs.push(...selector.ids);
  if (leftSelector?.type === 'EXPLICIT_LIST' && Array.isArray(leftSelector?.ids)) refs.push(...leftSelector.ids);
  if (rightSelector?.type === 'EXPLICIT_LIST' && Array.isArray(rightSelector?.ids)) refs.push(...rightSelector.ids);
  return uniq(refs);
}

function collectTagGroupRefs(payloadJson = {}, ruleType = 'TERM') {
  const normalized = normalizeRuleDraftSelector(payloadJson, ruleType);
  const selector = normalized.normalizedPayload?.selector;
  const leftSelector = normalized.normalizedPayload?.leftSelector;
  const rightSelector = normalized.normalizedPayload?.rightSelector;
  const tagIds = [];
  const groupIds = [];
  if (selector?.type === 'TAG') tagIds.push(...(Array.isArray(selector?.ids) ? selector.ids : []));
  if (selector?.type === 'GROUP') groupIds.push(...(Array.isArray(selector?.ids) ? selector.ids : []));
  if (leftSelector?.type === 'TAG') tagIds.push(...(Array.isArray(leftSelector?.ids) ? leftSelector.ids : []));
  if (leftSelector?.type === 'GROUP') groupIds.push(...(Array.isArray(leftSelector?.ids) ? leftSelector.ids : []));
  if (rightSelector?.type === 'TAG') tagIds.push(...(Array.isArray(rightSelector?.ids) ? rightSelector.ids : []));
  if (rightSelector?.type === 'GROUP') groupIds.push(...(Array.isArray(rightSelector?.ids) ? rightSelector.ids : []));
  return { tagIds: uniq(tagIds), groupIds: uniq(groupIds) };
}

export async function validateSelectorRefs({ deps, tenantId, ruleType, payloadJson }) {
  const safeTenantId = Number(tenantId);
  const missing = { elementIds: [], tagIds: [], groupIds: [] };
  const elementRefs = collectElementRefs(payloadJson, ruleType);
  const { tagIds, groupIds } = collectTagGroupRefs(payloadJson, ruleType);

  if (elementRefs.length > 0) {
    const byType = new Map();
    elementRefs.forEach((ref) => {
      const type = normalizeTypeFromRef(ref, ruleType);
      const id = normalizeIdFromRef(ref);
      if (!id) {
        missing.elementIds.push(String(ref));
        return;
      }
      if (!byType.has(type)) byType.set(type, []);
      byType.get(type).push({ ref: String(ref), id });
    });

    const checks = [];
    for (const [type, entries] of byType.entries()) {
      const ids = uniq(entries.map((x) => x.id));
      if (type === 'TERM') checks.push(deps.prisma.sensitiveLibraryTerm.findMany({ where: { tenantId: safeTenantId, id: { in: ids.map(Number) }, enabled: true }, select: { id: true } }).then((rows) => ({ type, rows, entries })));
      else if (type === 'ENTITY') checks.push(deps.prisma.sensitiveEntity.findMany({ where: { tenantId: safeTenantId, id: { in: ids.map(Number) }, enabled: true }, select: { id: true } }).then((rows) => ({ type, rows, entries })));
      else if (type === 'THEME') checks.push(deps.prisma.sensitiveTheme.findMany({ where: { tenantId: safeTenantId, id: { in: ids.map(Number) }, enabled: true }, select: { id: true } }).then((rows) => ({ type, rows, entries })));
      else if (type === 'COOCCURRENCE') checks.push(deps.prisma.sensitiveLibraryCooccurrence.findMany({ where: { tenantId: safeTenantId, id: { in: ids.map(Number) }, enabled: true }, select: { id: true } }).then((rows) => ({ type, rows, entries })));
      else entries.forEach((e) => missing.elementIds.push(e.ref));
    }

    const results = await Promise.all(checks);
    results.forEach(({ rows, entries }) => {
      const found = new Set(rows.map((r) => Number(r.id)));
      entries.forEach((entry) => {
        if (!found.has(Number(entry.id))) missing.elementIds.push(entry.ref);
      });
    });
  }

  if (tagIds.length > 0) {
    const tags = await deps.prisma.sensitiveTag.findMany({ where: { tenantId: safeTenantId, id: { in: tagIds }, status: 'ENABLED' }, select: { id: true } });
    const found = new Set(tags.map((r) => String(r.id)));
    missing.tagIds = tagIds.filter((id) => !found.has(String(id)));
  }
  if (groupIds.length > 0) {
    const groups = await deps.prisma.sensitiveGroup.findMany({ where: { tenantId: safeTenantId, id: { in: groupIds }, status: 'ENABLED' }, select: { id: true } });
    const found = new Set(groups.map((r) => String(r.id)));
    missing.groupIds = groupIds.filter((id) => !found.has(String(id)));
  }

  missing.elementIds = uniq(missing.elementIds);
  missing.tagIds = uniq(missing.tagIds);
  missing.groupIds = uniq(missing.groupIds);

  if (missing.elementIds.length || missing.tagIds.length || missing.groupIds.length) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_SELECTOR_REF',
      error: 'INVALID_SELECTOR_REF',
      missing,
    };
  }
  return { ok: true };
}

export default validateSelectorRefs;
