import { toDecisionDto } from "../../services/reviewDecisionService.js";
import { ensureTaskWithBook } from "./helpers.js";

export async function getTaskDecision({ deps, req }) {
  const taskId = Number(req.params.taskId);
  const ensured = await ensureTaskWithBook({ deps, taskId });
  if (!ensured) return { status: 404, body: { error: "task not found" } };

  const draft = await deps.decisionRepo.findDraftByTaskId({ taskId });
  if (draft) {
    return {
      status: 200,
      body: {
        decision: toDecisionDto(draft),
        taskStatus: ensured.task.status,
      },
    };
  }

  const submitted = await deps.decisionRepo.findLatestSubmittedByTaskId({ taskId });
  return {
    status: 200,
    body: {
      decision: toDecisionDto(submitted),
      taskStatus: ensured.task.status,
    },
  };
}
