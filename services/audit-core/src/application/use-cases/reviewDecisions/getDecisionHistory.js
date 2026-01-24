import { toDecisionHistoryDto } from "../../services/reviewDecisionService.js";
import { ensureTaskWithBook } from "./helpers.js";

export async function getDecisionHistory({ deps, req }) {
  const taskId = Number(req.params.taskId);
  const ensured = await ensureTaskWithBook({ deps, taskId });
  if (!ensured) return { status: 404, body: { error: "task not found" } };

  const history = await deps.decisionHistoryRepo.findByTaskId({ taskId });
  return {
    status: 200,
    body: {
      items: history.map(toDecisionHistoryDto),
    },
  };
}
