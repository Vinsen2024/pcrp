import { listMachineReviewRules } from "./listMachineReviewRules.js";

export async function getMachineReviewRuleDetail({ deps, req }) {
  const ruleId = typeof req?.params?.ruleId === "string" ? req.params.ruleId : "";
  if (!ruleId) return { status: 400, error: "ruleId is required" };

  const response = await listMachineReviewRules({ deps, req, query: {} });
  const item = response.items.find((rule) => String(rule.ruleId) === String(ruleId));
  if (!item) return { status: 404, error: "rule not found" };
  return { item };
}

export default getMachineReviewRuleDetail;
