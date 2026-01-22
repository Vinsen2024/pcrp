import {
  computePatternsSnapshot,
  loadTenantPatternData,
  matchTenantPatterns,
} from "../../../server/src/services/machineReviewPatterns.js";

export async function testMachineReview({ req }) {
  const { segments, patternIds } = req.body || {};
  if (!Array.isArray(segments) || segments.length === 0) {
    return { status: 400, error: "segments are required" };
  }

  const tenantId = req.user?.tenantId || null;
  const tenantPatterns = await loadTenantPatternData(tenantId, patternIds);
  if (!tenantPatterns.length) {
    return { ok: true, data: { signals: [], findings: [] } };
  }

  const { findings, signalMap } = matchTenantPatterns({
    segments,
    tenantPatterns,
  });

  const signals = Array.from(signalMap.values()).map((item) => ({
    dimension: "TENANT_PATTERN",
    evidence: {
      tag: item.tag,
      scoreTotal: item.scoreTotal,
      count: item.count,
      sample: item.sample,
    },
  }));

  return { ok: true, data: { signals, findings } };
}
