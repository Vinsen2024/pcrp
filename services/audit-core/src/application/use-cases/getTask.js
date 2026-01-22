export async function getTask({ prisma, req }) {
  const taskId = Number(req.params.taskId);
  const task = await prisma.reviewTask.findUnique({ where: { id: taskId } });
  if (!task) return { status: 404, error: "task not found" };

  const book = await prisma.book.findUnique({ where: { isbn: task.isbn } });
  return {
    id: task.id,
    taskType: task.taskType,
    source: task.source,
    status: task.status,
    isbn: task.isbn,
    usePlatformData: task.usePlatformData,
    book: book ? {
      title: book.title,
      author: book.author,
      publisher: book.publisher,
      publishDate: book.publishDate,
      binding: book.binding,
      coverUrl: book.coverUrl
    } : null,
    machineResult: task.machineResult,
    lockedBy: task.lockedBy,
    lockedAt: task.lockedAt,
    createdAt: task.createdAt,
    latestRecord: null,
  };
}
