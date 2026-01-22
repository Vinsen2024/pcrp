export async function listTaskAttachments({ prisma, req }) {
  const taskId = Number(req.params.taskId);
  const task = await prisma.reviewTask.findUnique({ where: { id: taskId } });
  if (!task) return { status: 404, error: "task not found" };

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

  const conditions = [];
  if (sessionIds.length) conditions.push({ uploadSessionId: { in: sessionIds } });
  if (recordIds.length) conditions.push({ recordId: { in: recordIds } });

  if (conditions.length === 0) {
    return [];
  }

  const attachments = await prisma.reviewAttachment.findMany({
    where: { OR: conditions },
    orderBy: { createdAt: "asc" }
  });

  return attachments;
}
