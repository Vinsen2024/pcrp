export async function replayMachineReviewBundle({ deps, req }) {
  const tenantId = Number(req?.user?.tenantId || 0);
  const bundleId = String(req?.query?.bundleId || '').trim();
  if (!tenantId) return { status: 400, error: 'tenantId is required' };
  if (!bundleId) return { status: 400, error: 'bundleId is required' };
  const item = await deps.ruleBundleRepo.findById({ tenantId, id: bundleId, includePayload: true });
  if (!item) return { status: 404, error: 'bundle not found' };
  const payload = item.payloadJson && typeof item.payloadJson === 'object' ? item.payloadJson : {};
  return {
    ok: true,
    bundle: {
      id: item.id,
      version: item.version,
      fingerprint: item.fingerprint,
      publishedAt: item.publishedAt,
      counts: payload?.meta?.counts || null,
      meta: payload?.meta || null,
      ruleSummary: Array.isArray(payload?.rules) ? payload.rules.map((rule) => ({
        ruleId: rule.ruleId,
        ruleType: rule.ruleType,
        matchMode: rule.matchMode || null,
        action: rule.action || null,
      })) : [],
      elementSummary: {
        terms: Array.isArray(payload?.elements?.terms) ? payload.elements.terms.length : 0,
        entities: Array.isArray(payload?.elements?.entities) ? payload.elements.entities.length : 0,
        themes: Array.isArray(payload?.elements?.themes) ? payload.elements.themes.length : 0,
        cooccurrences: Array.isArray(payload?.elements?.cooccurrences) ? payload.elements.cooccurrences.length : 0,
        listGroups: Array.isArray(payload?.elements?.lists?.groups) ? payload.elements.lists.groups.length : 0,
        listItems: Array.isArray(payload?.elements?.lists?.items) ? payload.elements.lists.items.length : 0,
      },
    },
  };
}

export default replayMachineReviewBundle;
