import { computeManagementRulesetHash, resolveCurrentExecutionRulesetHash } from "./ruleDraftHelpers.js";

export async function publishMachineReviewRuleset({ deps, req }) {
  // Deprecated by unified RuleBundle publish flow (/api/bundles/publish).
  const tenantId = Number(req?.user?.tenantId || 0);
  if (!tenantId) return { status: 400, error: "tenantId is required" };

  const drafts = await deps.machineReviewRuleDraftRepo.listByTenant({ tenantId });
  const activeDrafts = drafts.filter((draft) => ["READY", "ACTIVE", "DISABLED"].includes(String(draft.status).toUpperCase()));
  const executionRulesetHashBefore = await resolveCurrentExecutionRulesetHash({ deps, req });
  const managementRulesetHash = computeManagementRulesetHash({
    baseExecutionRulesetHash: executionRulesetHashBefore,
    tenantId,
    drafts: activeDrafts,
  });
  const effectiveAt = req?.body?.effectiveAt ? new Date(req.body.effectiveAt) : new Date();
  const versionName = typeof req?.body?.note === "string" && req.body.note.trim()
    ? req.body.note.trim()
    : `过滤规则版本-${effectiveAt.toISOString().slice(0, 19).replace("T", " ")}`;

  const readyIds = drafts
    .filter((draft) => String(draft.status).toUpperCase() === "READY")
    .map((draft) => draft.id);
  await deps.machineReviewRuleDraftRepo.markPublished({
    tenantId,
    ids: readyIds,
    rulesetHash: managementRulesetHash,
    publishedAt: effectiveAt,
  });

  const executionRulesetHashAfter = await resolveCurrentExecutionRulesetHash({ deps, req });
  const executionRulesetHash = executionRulesetHashAfter || executionRulesetHashBefore || null;

  let publishEffect = "NO_OP";
  if (executionRulesetHashBefore && executionRulesetHashAfter && executionRulesetHashBefore !== executionRulesetHashAfter) {
    publishEffect = "EXECUTION_CHANGED";
  } else if (readyIds.length > 0) {
    publishEffect = "MANAGEMENT_ONLY";
  }

  return {
    ok: true,
    // backward compatible: keep legacy field as management hash
    rulesetHash: managementRulesetHash,
    executionRulesetHash,
    managementRulesetHash,
    publishEffect,
    effectiveAt: effectiveAt.toISOString(),
    versionName,
    publishResult: {
      readyCount: readyIds.length,
      totalDraftCount: drafts.length,
    },
  };
}

export default publishMachineReviewRuleset;
