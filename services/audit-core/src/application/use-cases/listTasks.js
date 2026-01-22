import { toInt } from "../../shared/http/params.js";

export async function listTasks({ deps, req }) {
  const { bookRepo, taskRepo, recordRepo } = deps;
  const taskType = (req.query.taskType || "").toString();
  const source = (req.query.source || "").toString();
  const status = (req.query.status || "").toString();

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
      ? { in: ["PENDING", "IN_PROGRESS"] }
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
  const tasks = await taskRepo.findTasks({
    where,
    orderBy: [{ createdAt: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize
  });

  const isbns = [...new Set(tasks.map(t => t.isbn))];
  const books = await bookRepo.findBooksByIsbns({ isbns });
  const bookMap = new Map(books.map(b => [b.isbn, b]));

  // Attach book and latest record (if DONE)
  const taskIds = tasks.map(t => t.id);
  const latestRecords = await recordRepo.findLatestRecordsByTaskIds({ taskIds });
  const latestMap = new Map();
  for (const r of latestRecords) {
    if (!latestMap.has(r.taskId)) latestMap.set(r.taskId, r);
  }

  const items = tasks.map(t => ({
    id: t.id,
    taskType: t.taskType,
    source: t.source,
    status: t.status,
    isbn: t.isbn,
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

  return { page, pageSize, total, items };
}
