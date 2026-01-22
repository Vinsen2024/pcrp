export async function deleteTaskAttachment({ prisma, req }) {
  const taskId = Number(req.params.taskId);
  const attachmentId = Number(req.params.attachmentId);
  const task = await prisma.reviewTask.findUnique({ where: { id: taskId } });
  if (!task) return { status: 404, error: "task not found" };

  const attachment = await prisma.reviewAttachment.findUnique({ where: { id: attachmentId } });
  if (!attachment) return { status: 404, error: "attachment not found" };

  const sessions = await prisma.uploadSession.findMany({
    where: { boundTaskId: taskId },
    select: { id: true }
  });
  const sessionIds = sessions.map((s) => s.id);

  const records = await prisma.reviewRecord.findMany({
    where: { taskId },
    select: { id: true }
  });
  const recordIds = records.map((r) => r.id);

  const allowed =
    (attachment.uploadSessionId && sessionIds.includes(attachment.uploadSessionId)) ||
    (attachment.recordId && recordIds.includes(attachment.recordId));

  if (!allowed) return { status: 403, error: "attachment not linked to task" };

  await prisma.reviewAttachment.delete({ where: { id: attachmentId } });
  return { ok: true };
}
