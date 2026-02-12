import { buildElementProfiles, selectorMatchesElement } from './coverageImpact.js';

async function verifyElementBelongsTenant({ deps, tenantId, elementId, elementType }) {
  if (!deps?.prisma || !elementId) return false;
  const id = Number(elementId);
  if (!Number.isFinite(id)) return false;
  const checks = {
    term: () => deps.prisma.sensitiveLibraryTerm.findFirst({ where: { id, tenantId: Number(tenantId) } }),
    entity: () => deps.prisma.sensitiveEntity.findFirst({ where: { id, tenantId: Number(tenantId) } }),
    theme: () => deps.prisma.sensitiveTheme.findFirst({ where: { id, tenantId: Number(tenantId) } }),
    list: () => deps.prisma.sensitiveListItem.findFirst({ where: { id, tenantId: Number(tenantId) } }),
    cooccurrence: () => deps.prisma.sensitiveLibraryCooccurrence.findFirst({ where: { id, tenantId: Number(tenantId) } }),
  };
  if (elementType && checks[elementType]) return Boolean(await checks[elementType]());
  const results = await Promise.all(Object.values(checks).map((fn) => fn()));
  return results.some(Boolean);
}

export async function getRuleSelectors({ deps, req }) {
  const tenantId = Number(req?.user?.tenantId || 0);
  if (!tenantId) return { status: 400, error: 'tenantId is required' };
  const active = await deps.ruleBundleRepo.findActive({ tenantId });
  if (!active) return { ok: true, selectors: [], bundleId: null, bundleVersion: null };

  const payload = active.payloadJson && typeof active.payloadJson === 'object' ? active.payloadJson : {};
  const rules = Array.isArray(payload.rules) ? payload.rules : [];
  const profiles = buildElementProfiles(payload.elements || {});

  const elementId = req?.query?.elementId ? String(req.query.elementId) : null;
  const elementType = req?.query?.elementType ? String(req.query.elementType).toLowerCase() : null;

  if (elementId) {
    const belongs = await verifyElementBelongsTenant({ deps, tenantId, elementId, elementType });
    if (!belongs) return { status: 404, error: 'element not found in tenant scope' };
  }

  const target = elementId ? profiles.find((item) => item.elementId === elementId && (!elementType || item.elementType === elementType)) : null;

  const selectors = rules.map((rule) => {
    const selector = rule.selector || null;
    const coveredElements = profiles
      .filter((profile) => {
        const result = selectorMatchesElement(selector, profile);
        return result.matched;
      })
      .map((profile) => ({ elementId: profile.elementId, elementType: profile.elementType, key: profile.key }));

    const coversTarget = target ? Boolean(coveredElements.find((item) => item.key === target.key)) : null;
    return {
      ruleId: rule.ruleId,
      ruleType: rule.ruleType,
      selectorType: rule.selectorType || selector?.selectorType || 'TERM_QUERY',
      selector,
      matchMode: rule.matchMode,
      distance: rule.distance ?? null,
      distanceUnit: rule.distanceUnit || null,
      action: rule.action,
      dimension: rule.dimension || null,
      coveredElementCount: coveredElements.length,
      coversTarget,
      coveredElements: target ? coveredElements.filter((item) => item.key === target.key) : undefined,
    };
  });

  return {
    ok: true,
    bundleId: active.id,
    bundleVersion: active.version,
    selectors: target ? selectors.filter((item) => item.coversTarget) : selectors,
  };
}

export default getRuleSelectors;
