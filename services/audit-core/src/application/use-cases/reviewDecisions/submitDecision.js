import { recordDecisionHistory, toDecisionDto } from "../../services/reviewDecisionService.js";
import { buildDecisionData, ensureTaskWithBook, parseUserId } from "./helpers.js";

export async function submitDecision({ deps, req }) {
  const taskId = Number(req.params.taskId);
  const ensured = await ensureTaskWithBook({ deps, taskId });
  if (!ensured) return { status: 404, body: { error: "task not found" } };

  const base = buildDecisionData({ payload: req.body, bookId: ensured.book.id, taskId });
  if (base.error) return { status: 400, body: { error: base.error } };

  const userId = parseUserId(req);
  const now = new Date();

  const decision = await deps.prisma.$transaction(async () => {
    const submittedFromDraft = await deps.decisionRepo.submitDraft({
      taskId,
      data: {
        ...base.data,
        decidedBy: userId,
        decidedAt: now,
        consumedAt: null,
      },
    });

    const finalDecision = submittedFromDraft
      ? submittedFromDraft
      : await deps.decisionRepo.createSubmitted({
          data: {
            ...base.data,
            decidedBy: userId,
            decidedAt: now,
            consumedAt: null,
          },
        });

    await deps.taskRepo.updateTask({
      id: taskId,
      data: { status: "DONE", bookId: ensured.book.id },
    });

    return finalDecision;
  });

  await recordDecisionHistory({
    deps,
    decision,
    operation: "SUBMIT",
    operatedBy: userId,
    reason: "SUBMITTED",
  });

  return { status: 200, body: { decision: toDecisionDto(decision) } };
}
