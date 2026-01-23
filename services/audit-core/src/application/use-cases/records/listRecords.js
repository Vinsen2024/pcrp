import { toInt } from "../../../shared/http/params.js";

function buildWhere(params, isbnFilterList) {
  const {
    taskType,
    source,
    isbn,
    reviewer,
    humanResult,
    decision,
    ids,
    timeFrom,
    timeTo,
  } = params;

  const and = [];
  if (reviewer) and.push({ reviewer: { contains: reviewer } });
  if (humanResult) and.push({ humanResult });
  if (decision) and.push({ decision });
  if (isbn) and.push({ isbn: { contains: isbn } });
  if (ids) {
    const list = String(ids)
      .split(",")
      .map((x) => Number(x.trim()))
      .filter((n) => Number.isFinite(n));
    if (list.length === 0) {
      and.push({ id: { in: [-1] } });
    } else {
      and.push({ id: { in: list } });
    }
  }
  if (isbnFilterList) {
    if (isbnFilterList.length === 0) {
      and.push({ isbn: { in: ["__NO_MATCH__"] } });
    } else {
      and.push({ isbn: { in: isbnFilterList } });
    }
  }
  if (timeFrom || timeTo) {
    and.push({ createdAt: { gte: timeFrom || undefined, lte: timeTo || undefined } });
  }
  if (taskType || source) {
    and.push({
      task: {
        AND: [taskType ? { taskType } : {}, source ? { source } : {}]
      }
    });
  }
  return { AND: and };
}

export async function listRecords({ deps, req }) {
  const params = {
    taskType: (req.query.taskType || "").toString(),
    source: (req.query.source || "").toString(),
    isbn: (req.query.isbn || "").toString(),
    title: (req.query.title || "").toString(),
    author: (req.query.author || "").toString(),
    publisher: (req.query.publisher || "").toString(),
    reviewer: (req.query.reviewer || "").toString(),
    humanResult: (req.query.humanResult || "").toString(),
    decision: (req.query.decision || "").toString(),
    ids: (req.query.ids || "").toString(),
    timeFrom: req.query.timeFrom ? new Date(req.query.timeFrom.toString()) : null,
    timeTo: req.query.timeTo ? new Date(req.query.timeTo.toString()) : null,
  };

  const page = Math.max(1, toInt(req.query.page, 1));
  const pageSize = Math.min(100, Math.max(1, toInt(req.query.pageSize, 20)));

  const isbnFilterList = (params.title || params.author || params.publisher)
    ? await deps.bookRepo.findIsbnsByBookSearch({
        title: params.title,
        author: params.author,
        publisher: params.publisher,
      })
    : null;

  const where = buildWhere(params, isbnFilterList);

  const total = await deps.reviewRecordRepo.count({ where });
  const records = await deps.reviewRecordRepo.findManyWithTaskAndAttachments({
    where,
    orderBy: [{ createdAt: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });

  const isbns = [...new Set(records.map((r) => r.isbn))];
  const books = await deps.bookRepo.findBooksByIsbns({ isbns });
  const bookMap = new Map(books.map((b) => [b.isbn, b]));

  const items = records.map((r) => {
    const b = bookMap.get(r.isbn);
    return {
      id: r.id,
      taskId: r.taskId,
      taskType: r.task?.taskType,
      source: r.task?.source,
      isbn: r.isbn,
      book: b
        ? {
            title: b.title,
            author: b.author,
            publisher: b.publisher,
            publishDate: b.publishDate,
            binding: b.binding,
            coverUrl: b.coverUrl,
          }
        : null,
      machineResult: r.machineResult,
      humanResult: r.humanResult,
      decision: r.decision,
      passType: r.passType,
      sensitiveReason: r.sensitiveReason,
      remark: r.remark,
      reviewer: r.reviewer,
      createdAt: r.createdAt,
      attachmentCount: r.attachments?.length || 0,
    };
  });

  return { page, pageSize, total, items };
}
