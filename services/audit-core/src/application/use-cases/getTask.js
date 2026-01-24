import { maybeAutoApproveTask } from "../services/reviewDecisionService.js";

export async function getTask({ deps, req }) {
  const { taskRepo, bookRepo } = deps;
  const taskId = Number(req.params.taskId);
  const customerIdRaw = req.query.customerId;
  const customerId = customerIdRaw === undefined ? null : Number(customerIdRaw);

  let task = await taskRepo.findTaskById({ id: taskId });
  if (!task) return { status: 404, error: "task not found" };

  const ensuredBook = await bookRepo.ensureBookByIsbn({ isbn: task.isbn });
  if (!task.bookId || task.bookId !== ensuredBook.id) {
    task = await taskRepo.updateTask({
      id: task.id,
      data: { bookId: ensuredBook.id },
    });
  }

  const autoApproveResult = await maybeAutoApproveTask({
    deps,
    task,
    customerId: Number.isFinite(customerId) ? customerId : null,
  });
  task = autoApproveResult.task;

  const book = ensuredBook;
  return {
    id: task.id,
    taskType: task.taskType,
    source: task.source,
    status: task.status,
    bookId: task.bookId,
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
    autoApproved: autoApproveResult.autoApproved,
  };
}
