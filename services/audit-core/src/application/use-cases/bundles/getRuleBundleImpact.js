import { buildImpactReport } from './coverageImpact.js';

export async function getRuleBundleImpact({ deps, req }) {
  const tenantId = Number(req?.user?.tenantId || 0);
  const id = String(req?.params?.id || '').trim();
  if (!tenantId) return { status: 400, error: 'tenantId is required' };
  if (!id) return { status: 400, error: 'id is required' };

  const current = await deps.ruleBundleRepo.findById({ tenantId, id, includePayload: true });
  if (!current) return { status: 404, error: 'bundle not found' };

  const listed = await deps.ruleBundleRepo.listByTenant({ tenantId, page: 1, pageSize: 200 });
  const sorted = (listed.items || []).slice().sort((a, b) => Number(a.version) - Number(b.version));
  const idx = sorted.findIndex((item) => item.id === current.id);
  const prevSummary = idx > 0 ? sorted[idx - 1] : null;
  const previous = prevSummary ? await deps.ruleBundleRepo.findById({ tenantId, id: prevSummary.id, includePayload: true }) : null;

  const impactReport = buildImpactReport({
    previousBundlePayload: previous?.payloadJson || null,
    nextBundlePayload: current.payloadJson || {},
  });

  return {
    ok: true,
    bundleId: current.id,
    version: current.version,
    previousBundleId: previous?.id || null,
    impactReport,
  };
}

export default getRuleBundleImpact;
