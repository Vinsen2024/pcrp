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
    rulesetHash: publishResult.rulesetHash,
    effectiveAt: publishResult.effectiveAt,
    publishResult: publishResult.publishResult,
  };
}

export default publishMachineReviewRuleFast;
