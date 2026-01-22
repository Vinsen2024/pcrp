export async function unlockTask({ deps, req }) {
  const { taskRepo } = deps;
  const taskId = Number(req.params.taskId);
  const userId = String(req.user.id);

  const task = await taskRepo.findTaskById({ id: taskId });
  if (!task) return { status: 404, error: "task not found" };

  if (task.lockedBy && task.lockedBy !== userId) {
    return { status: 403, error: "not lock owner" };
  }

  await taskRepo.updateTask({
    id: taskId,
    data: { lockedBy: null, lockedAt: null, status: task.status === "IN_PROGRESS" ? "PENDING" : task.status }
  });

  return { ok: true };
}
