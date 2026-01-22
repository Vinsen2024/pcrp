import { computePatternsSnapshot } from "../../../server/src/services/machineReviewPatterns.js";

export async function getTenantPatternSnapshot({ deps, req }) {
  const tenantId = req.user?.tenantId;
  if (!tenantId) {
    return { status: 401, error: { message: "Unauthorized", code: "UNAUTHORIZED" } };
  }

  const patterns = await deps.tenantPatternRepo.findManyEnabledByTenant({ tenantId });
  const snapshot = computePatternsSnapshot(patterns);

  return { ok: true, data: { snapshot } };
}
