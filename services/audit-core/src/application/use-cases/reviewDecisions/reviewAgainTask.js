import { ensureTaskWithBook } from "./helpers.js";

const REVIEWABLE_STATUSES = new Set(["DONE", "AUTO_APPROVED"]);

export async function reviewAgainTask({ deps, req }) {
  const taskId = Number(req.params.taskId);
  const ensured = await ensureTaskWithBook({ deps, taskId });
  if (!ensured) return { status: 404, body: { error: "task not found" } };

  const task = ensured.task;
  if (!REVIEWABLE_STATUSES.has(task.status)) {
    return { status: 400, body: { error: "task must be DONE or AUTO_APPROVED" } };
  }

  const created = await deps.taskRepo.createTask({
    data: {
      taskType: task.taskType,
      source: task.source,
      status: "IN_REVIEW",
      isbn: task.isbn,
      bookId: task.bookId,
      customerId: task.customerId ?? null,
      referenceTaskId: task.id,
      machineResult: task.machineResult ?? null,
      usePlatformData: task.usePlatformData ?? false,
      orderItemId: task.orderItemId ?? null,
      lockedBy: null,
      lockedAt: null,
    },
  });

  return {
    status: 200,
    body: {
      taskId: created.id,
      referenceTaskId: task.id,
    },
  };
}
