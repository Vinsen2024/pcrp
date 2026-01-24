import { toDecisionDto } from "../../services/reviewDecisionService.js";
import { buildDecisionData, ensureTaskWithBook, parseUserId } from "./helpers.js";

export async function saveDecisionDraft({ deps, req }) {
  const taskId = Number(req.params.taskId);
  const ensured = await ensureTaskWithBook({ deps, taskId });
  if (!ensured) return { status: 404, body: { error: "task not found" } };

  const base = buildDecisionData({ payload: req.body, bookId: ensured.book.id, taskId });
  if (base.error) return { status: 400, body: { error: base.error } };

  const userId = parseUserId(req);

  const draft = await deps.decisionRepo.upsertDraftByTaskId({
    taskId,
    create: {
      ...base.data,
      decidedBy: userId,
      decidedAt: null,
      consumedAt: null,
    },
    update: {
      ...base.data,
      decidedBy: userId,
      decidedAt: null,
    },
  });

  return { status: 200, body: { decision: toDecisionDto(draft) } };
}
