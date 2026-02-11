import { computeDraftRulesetHash, resolveCurrentRulesetHash } from "./ruleDraftHelpers.js";

export async function publishMachineReviewRuleset({ deps, req }) {
  const tenantId = Number(req?.user?.tenantId || 0);
  if (!tenantId) return { status: 400, error: "tenantId is required" };

  const drafts = await deps.machineReviewRuleDraftRepo.listByTenant({ tenantId });
  const activeDrafts = drafts.filter((draft) => ["READY", "ACTIVE", "DISABLED"].includes(String(draft.status).toUpperCase()));
  const baseRulesetHash = await resolveCurrentRulesetHash({ deps, req });
  const rulesetHash = computeDraftRulesetHash({ baseRulesetHash, tenantId, drafts: activeDrafts });
  const effectiveAt = req?.body?.effectiveAt ? new Date(req.body.effectiveAt) : new Date();

  const readyIds = drafts
    .filter((draft) => String(draft.status).toUpperCase() === "READY")
    .map((draft) => draft.id);
  await deps.machineReviewRuleDraftRepo.markPublished({
    tenantId,
    ids: readyIds,
    rulesetHash,
    publishedAt: effectiveAt,
  });

  return {
    ok: true,
    rulesetHash,
    effectiveAt: effectiveAt.toISOString(),
    publishResult: {
      readyCount: readyIds.length,
      totalDraftCount: drafts.length,
    },
  };
}

export default publishMachineReviewRuleset;
