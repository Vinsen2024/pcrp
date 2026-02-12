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

function collectElementRefs(payloadJson = {}) {
  const selector = payloadJson?.selector && typeof payloadJson.selector === 'object' ? payloadJson.selector : null;
  const leftSelector = payloadJson?.leftSelector && typeof payloadJson.leftSelector === 'object' ? payloadJson.leftSelector : null;
  const rightSelector = payloadJson?.rightSelector && typeof payloadJson.rightSelector === 'object' ? payloadJson.rightSelector : null;
  const refs = [];
  if (selector?.elementId) refs.push(selector.elementId);
  if (Array.isArray(selector?.elementIds)) refs.push(...selector.elementIds);
  if (leftSelector?.elementId) refs.push(leftSelector.elementId);
  if (Array.isArray(leftSelector?.elementIds)) refs.push(...leftSelector.elementIds);
  if (rightSelector?.elementId) refs.push(rightSelector.elementId);
  if (Array.isArray(rightSelector?.elementIds)) refs.push(...rightSelector.elementIds);
  if (payloadJson.elementId) refs.push(payloadJson.elementId);
  if (Array.isArray(payloadJson.elementIds)) refs.push(...payloadJson.elementIds);
  if (Array.isArray(payloadJson.leftElementIds)) refs.push(...payloadJson.leftElementIds);
  if (Array.isArray(payloadJson.rightElementIds)) refs.push(...payloadJson.rightElementIds);
  if (payloadJson.leftElementId) refs.push(payloadJson.leftElementId);
  if (payloadJson.rightElementId) refs.push(payloadJson.rightElementId);
  return uniq(refs);
}

function collectTagGroupRefs(payloadJson = {}) {
  const selector = payloadJson?.selector && typeof payloadJson.selector === 'object' ? payloadJson.selector : null;
  const leftSelector = payloadJson?.leftSelector && typeof payloadJson.leftSelector === 'object' ? payloadJson.leftSelector : null;
  const rightSelector = payloadJson?.rightSelector && typeof payloadJson.rightSelector === 'object' ? payloadJson.rightSelector : null;
  const tagIds = [];
  const groupIds = [];
  if (selector?.tag) tagIds.push(selector.tag);
  if (Array.isArray(selector?.tags)) tagIds.push(...selector.tags);
  if (Array.isArray(selector?.tagIds)) tagIds.push(...selector.tagIds);
  if (selector?.groupId) groupIds.push(selector.groupId);
  if (selector?.collectionId) groupIds.push(selector.collectionId);
  if (Array.isArray(selector?.groupIds)) groupIds.push(...selector.groupIds);
  if (leftSelector?.tag) tagIds.push(leftSelector.tag);
  if (Array.isArray(leftSelector?.tags)) tagIds.push(...leftSelector.tags);
  if (Array.isArray(leftSelector?.tagIds)) tagIds.push(...leftSelector.tagIds);
  if (leftSelector?.groupId) groupIds.push(leftSelector.groupId);
  if (leftSelector?.collectionId) groupIds.push(leftSelector.collectionId);
  if (Array.isArray(leftSelector?.groupIds)) groupIds.push(...leftSelector.groupIds);
  if (rightSelector?.tag) tagIds.push(rightSelector.tag);
  if (Array.isArray(rightSelector?.tags)) tagIds.push(...rightSelector.tags);
  if (Array.isArray(rightSelector?.tagIds)) tagIds.push(...rightSelector.tagIds);
  if (rightSelector?.groupId) groupIds.push(rightSelector.groupId);
  if (rightSelector?.collectionId) groupIds.push(rightSelector.collectionId);
  if (Array.isArray(rightSelector?.groupIds)) groupIds.push(...rightSelector.groupIds);
  if (payloadJson.tag) tagIds.push(payloadJson.tag);
  if (Array.isArray(payloadJson.tags)) tagIds.push(...payloadJson.tags);
  if (Array.isArray(payloadJson.tagIds)) tagIds.push(...payloadJson.tagIds);
  if (payloadJson.groupId) groupIds.push(payloadJson.groupId);
  if (payloadJson.collectionId) groupIds.push(payloadJson.collectionId);
  if (Array.isArray(payloadJson.groupIds)) groupIds.push(...payloadJson.groupIds);
  return { tagIds: uniq(tagIds), groupIds: uniq(groupIds) };
}

export async function validateSelectorRefs({ deps, tenantId, ruleType, payloadJson }) {
  const safeTenantId = Number(tenantId);
  const missing = { elementIds: [], tagIds: [], groupIds: [] };
  const elementRefs = collectElementRefs(payloadJson);
  const { tagIds, groupIds } = collectTagGroupRefs(payloadJson);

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
