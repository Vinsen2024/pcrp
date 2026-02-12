export async function getActiveRuleBundle({ deps, req }) {
  const tenantId = Number(req?.user?.tenantId || req?.query?.tenantId || 0);
  if (!tenantId) return { status: 400, error: 'tenantId is required' };
  const includeImpactSelectors = String(req?.query?.includeImpactSelectors || '0') === '1';
  const active = await deps.ruleBundleRepo.findActive({ tenantId });
  if (!active) return { ok: true, item: null };
  const item = {
    bundleId: active.id,
    version: active.version,
    fingerprint: active.fingerprint,
    counts: active.counts,
    publishedAt: active.publishedAt,
    createdAt: active.createdAt,
  };
  if (includeImpactSelectors) {
    item.impactSelectors = Array.isArray(active?.payloadJson?.rules)
      ? active.payloadJson.rules.map((rule) => ({
        ruleId: rule.ruleId,
        ruleType: rule.ruleType,
        selectorType: rule.selectorType || rule?.selector?.selectorType || 'TERM_QUERY',
        selector: rule.selector || null,
        matchMode: rule.matchMode,
      }))
      : [];
  }
  return { ok: true, item };
}

export default getActiveRuleBundle;
