import { toInt } from "../../../shared/http/params.js";

export async function getPermanentPassBooks({ deps, req }) {
  const isbn = (req.query.isbn || "").toString();
  const title = (req.query.title || "").toString();
  const author = (req.query.author || "").toString();
  const publisher = (req.query.publisher || "").toString();

  const page = Math.max(1, toInt(req.query.page, 1));
  const pageSize = Math.min(100, Math.max(1, toInt(req.query.pageSize, 20)));

  let bookIsbns = null;
  if (title || author || publisher) {
    bookIsbns = await deps.bookRepo.findIsbnsByBookSearch({ title, author, publisher });
    if (bookIsbns.length === 0) {
      return { page, pageSize, total: 0, items: [] };
    }
  }

  const where = {
    decision: "PASS",
    passType: "PERMANENT",
    ...(isbn ? { isbn: { contains: isbn } } : {}),
    ...(bookIsbns ? { isbn: { in: bookIsbns } } : {}),
  };

  const rows = await deps.decisionRepo.findMany({
    where,
    orderBy: [{ createdAt: "desc" }],
    take: 10000,
    select: {
      id: true,
      isbn: true,
      decision: true,
      passType: true,
      reviewer: true,
      createdAt: true,
      remark: true,
    },
  });

  const seen = new Set();
  const latest = [];
  for (const r of rows) {
    if (seen.has(r.isbn)) continue;
    seen.add(r.isbn);
    latest.push(r);
  }

  const total = latest.length;
  const slice = latest.slice((page - 1) * pageSize, (page - 1) * pageSize + pageSize);

  const isbns = slice.map((x) => x.isbn);
  const books = await deps.bookRepo.findBooksByIsbns({ isbns });
  const bookMap = new Map(books.map((b) => [b.isbn, b]));

  const items = slice.map((r) => {
    const b = bookMap.get(r.isbn);
    return {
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
      latestDecision: {
        id: r.id,
        decision: r.decision,
        passType: r.passType,
        reviewer: r.reviewer,
        createdAt: r.createdAt,
        remark: r.remark,
      }
    };
  });

  return { page, pageSize, total, items };
}
