export function assertFindingsRulesetHashConsistency({
  job,
  findings,
  logger = console,
}) {
  const expectedHash = job?.rulesetHash ?? null;
  if (!expectedHash) return;

  const list = Array.isArray(findings) ? findings : [];
  const mismatch = list.find((finding) => (finding?.rulesetHash ?? null) !== expectedHash);
  if (!mismatch) return;

  const error = new Error("finding.rulesetHash must equal job.rulesetHash");
  logger.error("[machine-review.findings-ruleset-hash-mismatch]", {
    jobId: job?.id ?? null,
    taskId: job?.taskId ?? mismatch?.taskId ?? null,
    expectedRulesetHash: expectedHash,
    actualRulesetHash: mismatch?.rulesetHash ?? null,
  });
  throw error;
}

export default assertFindingsRulesetHashConsistency;
