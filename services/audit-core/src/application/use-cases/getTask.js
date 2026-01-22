export async function getTask({ deps, req }) {
  const { taskRepo, bookRepo } = deps;
  const taskId = Number(req.params.taskId);
  const task = await taskRepo.findTaskById({ id: taskId });
  if (!task) return { status: 404, error: "task not found" };

  const book = await bookRepo.findBookByIsbn({ isbn: task.isbn });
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
