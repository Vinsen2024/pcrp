import { toInt } from '../../../shared/http/params.js';

export async function listRuleBundles({ deps, req }) {
  const tenantId = Number(req?.user?.tenantId || 0);
  if (!tenantId) return { status: 400, error: 'tenantId is required' };
  const page = Math.max(1, toInt(req.query.page, 1));
  const pageSize = Math.min(100, Math.max(1, toInt(req.query.pageSize, 20)));
  const payload = await deps.ruleBundleRepo.listByTenant({ tenantId, page, pageSize });
  return { ok: true, ...payload };
}

export default listRuleBundles;
