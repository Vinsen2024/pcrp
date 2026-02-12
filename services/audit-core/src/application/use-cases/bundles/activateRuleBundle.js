export async function activateRuleBundle({ deps, req }) {
  const tenantId = Number(req?.user?.tenantId || req?.body?.tenantId || 0);
  const id = String(req?.params?.id || '').trim();
  if (!tenantId) return { status: 400, error: 'tenantId is required' };
  if (!id) return { status: 400, error: 'id is required' };
  const item = await deps.ruleBundleRepo.activate({ tenantId, id });
  if (!item) return { status: 404, error: 'bundle not found' };
  return { ok: true, activeBundleId: item.id, version: item.version, fingerprint: item.fingerprint, counts: item.counts };
}

export default activateRuleBundle;
