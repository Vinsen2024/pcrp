export async function lockTask({ prisma, req }) {
  const taskId = Number(req.params.taskId);
  const userId = String(req.user.id);

  const task = await prisma.reviewTask.findUnique({ where: { id: taskId } });
  if (!task) return { status: 404, error: "task not found" };

  if (task.lockedBy && task.lockedBy !== userId) {
    return { status: 409, error: `locked by ${task.lockedBy}` };
  }

  const updated = await prisma.reviewTask.update({
    where: { id: taskId },
    data: { lockedBy: userId, lockedAt: new Date(), status: task.status === "PENDING" ? "IN_PROGRESS" : task.status }
  });

  return { ok: true, lockedBy: updated.lockedBy, lockedAt: updated.lockedAt };
}
