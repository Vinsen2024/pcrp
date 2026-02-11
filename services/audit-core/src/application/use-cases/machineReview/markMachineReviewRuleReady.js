export async function markMachineReviewRuleReady({ deps, req }) {
  const tenantId = Number(req?.user?.tenantId || 0);
  const ruleId = String(req?.params?.ruleId || "").trim();
  if (!tenantId || !ruleId) return { status: 400, error: "tenantId/ruleId is required" };

  const existing = await deps.machineReviewRuleDraftRepo.findById({ tenantId, id: ruleId });
  if (!existing) return { status: 404, error: "rule draft not found" };
  if (String(existing.status).toUpperCase() === "DISABLED") {
    return { status: 409, error: "disabled rule cannot be marked ready" };
  }

  const updated = await deps.machineReviewRuleDraftRepo.update({
    tenantId,
    id: ruleId,
    data: { status: "READY", updatedBy: req?.user?.id || null },
  });
  return { item: updated };
}

export default markMachineReviewRuleReady;
