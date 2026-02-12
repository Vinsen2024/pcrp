export async function getRuleBundleById({ deps, req }) {
  const tenantId = Number(req?.user?.tenantId || 0);
  const id = String(req?.params?.id || '').trim();
  if (!tenantId) return { status: 400, error: 'tenantId is required' };
  if (!id) return { status: 400, error: 'id is required' };
  const includePayload = String(req?.query?.includePayload || '0') === '1';
  const item = await deps.ruleBundleRepo.findById({ tenantId, id, includePayload });
  if (!item) return { status: 404, error: 'bundle not found' };
  return { ok: true, item };
}

export default getRuleBundleById;
