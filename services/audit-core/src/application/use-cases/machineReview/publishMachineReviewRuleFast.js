import { markMachineReviewRuleReady } from "./markMachineReviewRuleReady.js";
import { publishMachineReviewRuleset } from "./publishMachineReviewRuleset.js";

export async function publishMachineReviewRuleFast({ deps, req }) {
  const readyResult = await markMachineReviewRuleReady({ deps, req });
  if (readyResult?.error) return readyResult;

  const publishResult = await publishMachineReviewRuleset({ deps, req });
  if (publishResult?.error) return publishResult;

  return {
    ok: true,
    item: readyResult.item,
    executionRulesetHash: publishResult.executionRulesetHash,
    managementRulesetHash: publishResult.managementRulesetHash,
    publishEffect: publishResult.publishEffect,
    rulesetHash: publishResult.rulesetHash,
    effectiveAt: publishResult.effectiveAt,
    publishResult: publishResult.publishResult,
  };
}

export default publishMachineReviewRuleFast;
