import { listMachineReviewRules } from "./listMachineReviewRules.js";

export async function disableMachineReviewRule({ deps, req }) {
  const tenantId = Number(req?.user?.tenantId || 0);
  const ruleId = String(req?.params?.ruleId || "").trim();
  if (!tenantId || !ruleId) return { status: 400, error: "tenantId/ruleId is required" };

  let existing = await deps.machineReviewRuleDraftRepo.findById({ tenantId, id: ruleId });
  if (!existing) {
    const rulesPayload = await listMachineReviewRules({ deps, req, query: {} });
    const activeRule = Array.isArray(rulesPayload?.items)
      ? rulesPayload.items.find((item) => String(item?.ruleId) === ruleId)
      : null;
    if (!activeRule) {
      return { status: 404, error: "rule not found in active ruleset" };
    }

    const payloadJson = {
      summary: activeRule.summary || null,
      ...(activeRule.ruleEvidence && typeof activeRule.ruleEvidence === "object" ? activeRule.ruleEvidence : {}),
    };

    existing = await deps.machineReviewRuleDraftRepo.upsert({
      tenantId,
      id: ruleId,
      data: {
        ruleType: String(activeRule.ruleType || "TERM").toUpperCase(),
        ruleTrack: String(activeRule.ruleTrack || "ELEMENT_BASED").toUpperCase(),
        status: "DRAFT",
        payloadJson,
        createdBy: req?.user?.id || null,
        updatedBy: req?.user?.id || null,
      },
    });
  }

  const updated = await deps.machineReviewRuleDraftRepo.update({
    tenantId,
    id: ruleId,
    data: { status: "DISABLED", updatedBy: req?.user?.id || null },
  });
  return { item: updated };
}

export default disableMachineReviewRule;
