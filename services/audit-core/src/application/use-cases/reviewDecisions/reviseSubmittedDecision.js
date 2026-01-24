import { recordDecisionHistory, toDecisionDto } from "../../services/reviewDecisionService.js";
import {
  buildDecisionData,
  decisionLockedError,
  ensureTaskWithBook,
  parseUserId,
} from "./helpers.js";

export async function reviseSubmittedDecision({ deps, req }) {
  const taskId = Number(req.params.taskId);
  const ensured = await ensureTaskWithBook({ deps, taskId });
  if (!ensured) return { status: 404, body: { error: "task not found" } };

  const base = buildDecisionData({ payload: req.body, bookId: ensured.book.id, taskId });
  if (base.error) return { status: 400, body: { error: base.error } };

  const userId = parseUserId(req);
  const result = await deps.decisionRepo.updateSubmittedUnlocked({ taskId, data: base.data });
  if (result.error === "NOT_FOUND") {
    return { status: 404, body: { error: "submitted decision not found" } };
  }
  if (result.error === "LOCKED") {
    return decisionLockedError();
  }

  await deps.taskRepo.updateTask({ id: taskId, data: { status: "DONE" } });
  await recordDecisionHistory({
    deps,
    decision: result.decision,
    operation: "UPDATE",
    operatedBy: userId,
    reason: "SUBMITTED_UPDATED",
  });
  return { status: 200, body: { decision: toDecisionDto(result.decision) } };
}
