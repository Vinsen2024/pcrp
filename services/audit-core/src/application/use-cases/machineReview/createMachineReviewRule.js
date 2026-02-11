import { buildDraftPayload, canMutateRuleType, normalizeRuleTrack, normalizeRuleType } from "./ruleDraftHelpers.js";

export async function createMachineReviewRule({ deps, req }) {
  const tenantId = Number(req?.user?.tenantId || 0);
  if (!tenantId) return { status: 400, error: "tenantId is required" };
  const ruleType = normalizeRuleType(req?.body?.ruleType);
  if (!ruleType || !canMutateRuleType(ruleType)) {
    return { status: 400, error: "only TERM/MATRIX/LIST rules can be created" };
  }

  const ruleTrack = normalizeRuleTrack(req?.body?.ruleTrack) || "ELEMENT_BASED";
  const draftId = typeof req?.body?.ruleId === "string" && req.body.ruleId.trim()
    ? req.body.ruleId.trim()
    : `${ruleType.toLowerCase()}:draft:${Date.now()}`;

  const existing = await deps.machineReviewRuleDraftRepo.findById({ tenantId, id: draftId });
  if (existing) return { status: 409, error: "rule already exists" };

  const payloadJson = buildDraftPayload({ ruleType, body: req?.body || {} });
  const draft = await deps.machineReviewRuleDraftRepo.upsert({
    tenantId,
    id: draftId,
    data: {
      ruleType,
      ruleTrack,
      status: "DRAFT",
      payloadJson,
      createdBy: req?.user?.id || null,
      updatedBy: req?.user?.id || null,
    },
  });

  return { item: draft };
}

export default createMachineReviewRule;
