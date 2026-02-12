import { buildDraftPayload, ensureMutableDraftStatus } from "./ruleDraftHelpers.js";
import { validateSelectorRefs } from "./selectorRefValidation.js";

export async function updateMachineReviewRule({ deps, req }) {
  const tenantId = Number(req?.user?.tenantId || 0);
  if (!tenantId) return { status: 400, error: "tenantId is required" };
  const ruleId = String(req?.params?.ruleId || "").trim();
  if (!ruleId) return { status: 400, error: "ruleId is required" };

  const existing = await deps.machineReviewRuleDraftRepo.findById({ tenantId, id: ruleId });
  if (!existing) return { status: 404, error: "rule draft not found" };
  if (!ensureMutableDraftStatus(existing.status)) {
    return { status: 409, error: "only DRAFT/READY rules can be edited" };
  }

  const payloadJson = buildDraftPayload({ ruleType: existing.ruleType, body: req?.body || {} });
  const selectorValidation = await validateSelectorRefs({ deps, tenantId, ruleType: existing.ruleType, payloadJson });
  if (!selectorValidation.ok) return selectorValidation;

  const updated = await deps.machineReviewRuleDraftRepo.update({
    tenantId,
    id: ruleId,
    data: {
      payloadJson,
      status: req?.body?.status && ensureMutableDraftStatus(req.body.status) ? req.body.status : existing.status,
      updatedBy: req?.user?.id || null,
    },
  });

  return { item: updated };
}

export default updateMachineReviewRule;
