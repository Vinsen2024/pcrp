import { toInt } from "../../shared/http/params.js";

export async function listTasks({ deps, req }) {
  const { bookRepo, taskRepo, recordRepo, decisionRepo } = deps;
  const taskType = (req.query.taskType || "").toString();
  const source = (req.query.source || "").toString();
  const status = (req.query.status || "").toString();
  const statusDetail = (req.query.statusDetail || "ALL").toString().toUpperCase();

  const isbn = (req.query.isbn || "").toString();
  const title = (req.query.title || "").toString();
  const author = (req.query.author || "").toString();
  const publisher = (req.query.publisher || "").toString();

  const page = Math.max(1, toInt(req.query.page, 1));
  const pageSize = Math.min(100, Math.max(1, toInt(req.query.pageSize, 20)));

  // Book filters: we do a 2-step filter so we can search by title/author/publisher
  let isbnFilterList = null;
  if (title || author || publisher) {
    const isbns = await bookRepo.findIsbnsByBookSearch({ title, author, publisher });
    isbnFilterList = isbns;
    if (isbnFilterList.length === 0) {
      return { page, pageSize, total: 0, items: [] };
    }
  }

  const statusFilter =
    status === "PENDING"
      ? { in: ["PENDING", "IN_PROGRESS", "IN_REVIEW"] }
      : status
      ? status
      : undefined;

  const where = {
    AND: [
      taskType ? { taskType } : {},
      source ? { source } : {},
      statusFilter ? { status: statusFilter } : {},
      isbn ? { isbn: { contains: isbn } } : {},
      isbnFilterList ? { isbn: { in: isbnFilterList } } : {}
    ]
  };

  const total = await taskRepo.countTasks({ where });

  let tasks = [];
  let filteredTotal = total;

  const shouldFilterByStatusDetail = statusDetail && statusDetail !== "ALL";
  if (shouldFilterByStatusDetail) {
    const allTasks = await taskRepo.findTasks({
      where,
      orderBy: [{ createdAt: "desc" }],
      skip: 0,
      take: 10000,
    });
    const taskIdsAll = allTasks.map((t) => t.id);
    const draftsAll = await decisionRepo.findDraftsByTaskIds({ taskIds: taskIdsAll });
    const submittedAll = await decisionRepo.findLatestSubmittedByTaskIds({ taskIds: taskIdsAll });
    const draftSetAll = new Set(draftsAll.map((d) => d.taskId));
    const submittedSetAll = new Set();
    for (const s of submittedAll) {
      if (!submittedSetAll.has(s.taskId)) submittedSetAll.add(s.taskId);
    }

    const computeStatusDetail = (task) => {
      if (task.status === "AUTO_APPROVED") return "AUTO_APPROVED";
      if (task.status === "DONE") return "SUBMITTED";
      if (draftSetAll.has(task.id)) return "DRAFT";
      if (submittedSetAll.has(task.id)) return "SUBMITTED";
      return "PENDING_DECISION";
    };

    const filtered = allTasks.filter((task) => computeStatusDetail(task) === statusDetail);
    filteredTotal = filtered.length;
    tasks = filtered.slice((page - 1) * pageSize, (page - 1) * pageSize + pageSize);
  } else {
    tasks = await taskRepo.findTasks({
      where,
      orderBy: [{ createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize
    });
  }

  const isbns = [...new Set(tasks.map(t => t.isbn))];
  const books = await bookRepo.findBooksByIsbns({ isbns });
  const bookMap = new Map(books.map(b => [b.isbn, b]));

  const taskIds = tasks.map((t) => t.id);
  const drafts = await decisionRepo.findDraftsByTaskIds({ taskIds });
  const submitted = await decisionRepo.findLatestSubmittedByTaskIds({ taskIds });
  const draftSet = new Set(drafts.map((d) => d.taskId));
  const submittedSet = new Set();
  for (const s of submitted) {
    if (!submittedSet.has(s.taskId)) submittedSet.add(s.taskId);
  }

  // Attach book and latest record (if DONE)
  const latestRecords = await recordRepo.findLatestRecordsByTaskIds({ taskIds });
  const latestMap = new Map();
  for (const r of latestRecords) {
    if (!latestMap.has(r.taskId)) latestMap.set(r.taskId, r);
  }

  const computeStatusDetail = (task) => {
    if (task.status === "AUTO_APPROVED") return "AUTO_APPROVED";
    if (task.status === "DONE") return "SUBMITTED";
    if (draftSet.has(task.id)) return "DRAFT";
    if (submittedSet.has(task.id)) return "SUBMITTED";
    return "PENDING_DECISION";
  };

  const items = tasks.map(t => ({
    id: t.id,
    taskType: t.taskType,
    source: t.source,
    status: t.status,
    statusDetail: computeStatusDetail(t),
    isbn: t.isbn,
    bookId: t.bookId,
    customerId: t.customerId,
    referenceTaskId: t.referenceTaskId,
    usePlatformData: t.usePlatformData,
    book: bookMap.get(t.isbn) ? {
      title: bookMap.get(t.isbn).title,
      author: bookMap.get(t.isbn).author,
      publisher: bookMap.get(t.isbn).publisher,
      publishDate: bookMap.get(t.isbn).publishDate,
      binding: bookMap.get(t.isbn).binding,
      coverUrl: bookMap.get(t.isbn).coverUrl
    } : null,
    machineResult: t.machineResult,
    lockedBy: t.lockedBy,
    lockedAt: t.lockedAt,
    createdAt: t.createdAt,
    latestRecord: latestMap.get(t.id) ? {
      id: latestMap.get(t.id).id,
      humanResult: latestMap.get(t.id).humanResult,
      passType: latestMap.get(t.id).passType,
      reviewer: latestMap.get(t.id).reviewer,
      createdAt: latestMap.get(t.id).createdAt
    } : null
  }));

  return { page, pageSize, total: shouldFilterByStatusDetail ? filteredTotal : total, items };
}
