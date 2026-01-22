export async function lockTask({ deps, req }) {
  const { taskRepo } = deps;
  const taskId = Number(req.params.taskId);
  const userId = String(req.user.id);

  const task = await taskRepo.findTaskById({ id: taskId });
  if (!task) return { status: 404, error: "task not found" };

  if (task.lockedBy && task.lockedBy !== userId) {
    return { status: 409, error: `locked by ${task.lockedBy}` };
  }

  const updated = await taskRepo.updateTask({
    id: taskId,
    data: { lockedBy: userId, lockedAt: new Date(), status: task.status === "PENDING" ? "IN_PROGRESS" : task.status }
  });

  return { ok: true, lockedBy: updated.lockedBy, lockedAt: updated.lockedAt };
}
