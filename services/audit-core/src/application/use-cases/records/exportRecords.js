import * as XLSX from "xlsx";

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

export async function exportRecords({ deps, req }) {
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

  const isbnFilterList = (params.title || params.author || params.publisher)
    ? await deps.bookRepo.findIsbnsByBookSearch({
        title: params.title,
        author: params.author,
        publisher: params.publisher,
      })
    : null;

  const where = buildWhere(params, isbnFilterList);
  const records = await deps.reviewRecordRepo.findManyWithTask({
    where,
    orderBy: [{ createdAt: "desc" }],
    take: 5000,
  });

  const isbns = [...new Set(records.map((r) => r.isbn))];
  const books = await deps.bookRepo.findBooksByIsbns({ isbns });
  const bookMap = new Map(books.map((b) => [b.isbn, b]));

  const header = [
    "任务类型",
    "来源",
    "ISBN",
    "书名",
    "作者",
    "出版社",
    "出版时间",
    "装帧",
    "机审结果",
    "人审结果",
    "结果应用",
    "敏感原因",
    "通过方式",
    "审读员",
    "审读时间",
    "备注",
  ];

  const rows = records.map((r) => {
    const b = bookMap.get(r.isbn);
    return [
      r.task?.taskType || "",
      r.task?.source || "",
      r.isbn,
      b?.title || "",
      b?.author || "",
      b?.publisher || "",
      b?.publishDate || "",
      b?.binding || "",
      r.machineResult || "",
      r.humanResult || "",
      r.decision || "",
      r.sensitiveReason || "",
      r.passType || "",
      r.reviewer || "",
      r.createdAt ? new Date(r.createdAt).toLocaleString("zh-CN", { hour12: false }) : "",
      r.remark || "",
    ];
  });

  const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "审读结果");
  const out = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

  return {
    buffer: out,
    filename: "审读结果.xlsx",
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  };
}
