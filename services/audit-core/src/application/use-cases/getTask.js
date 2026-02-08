import {
  maybeAutoApproveTask,
  resolveReusablePassForeverDecision,
  toDecisionDto,
} from "../services/reviewDecisionService.js";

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
  let autoApprovedDecision = autoApproveResult.decision
    ? toDecisionDto(autoApproveResult.decision)
    : null;
  if (!autoApprovedDecision && task.status === "AUTO_APPROVED" && task.bookId) {
    const reused = await resolveReusablePassForeverDecision({
      deps,
      bookId: task.bookId,
      customerId: Number.isFinite(customerId) ? customerId : null,
    });
    autoApprovedDecision = toDecisionDto(reused);
  }
  return {
    id: task.id,
    taskType: task.taskType,
    source: task.source,
    status: task.status,
    bookId: task.bookId,
    isbn: task.isbn,
    customerId: task.customerId,
    referenceTaskId: task.referenceTaskId,
    usePlatformData: task.usePlatformData,
    book: book ? {
      title: book.title,
      author: book.author,
      subtitle: book.subtitle,
      translatedTitle: book.translatedTitle,
      editor: book.editor,
      translator: book.translator,
      publisher: book.publisher,
      publishDate: book.publishDate,
      language: book.language,
      publishCountry: book.publishCountry,
      dimension: book.dimension,
      subject: book.subject,
      audience: book.audience,
      summary: book.summary,
      authorIntro: book.authorIntro,
      catalog: book.catalog,
      otherInfo: book.otherInfo,
      binding: book.binding,
      edition: book.edition,
      pages: book.pages,
      size: book.size,
      weight: book.weight,
      price: book.price,
      coverUrl: book.coverUrl
    } : null,
    machineResult: task.machineResult,
    lockedBy: task.lockedBy,
    lockedAt: task.lockedAt,
    createdAt: task.createdAt,
    latestRecord: null,
    autoApproved: autoApproveResult.autoApproved,
    autoApprovedDecision,
  };
}
