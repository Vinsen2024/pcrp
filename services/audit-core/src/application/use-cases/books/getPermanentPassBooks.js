import { toInt } from "../../../shared/http/params.js";

export async function getPermanentPassBooks({ deps, req }) {
  const isbn = (req.query.isbn || "").toString();
  const title = (req.query.title || "").toString();
  const author = (req.query.author || "").toString();
  const publisher = (req.query.publisher || "").toString();

  const page = Math.max(1, toInt(req.query.page, 1));
  const pageSize = Math.min(100, Math.max(1, toInt(req.query.pageSize, 20)));

  let bookIsbns = null;
  let bookIds = null;
  if (title || author || publisher) {
    bookIsbns = await deps.bookRepo.findIsbnsByBookSearch({ title, author, publisher });
    if (bookIsbns.length === 0) {
      return { page, pageSize, total: 0, items: [] };
    }
    const matchedBooks = await deps.bookRepo.findBooksByIsbns({ isbns: bookIsbns });
    bookIds = matchedBooks.map((b) => b.id);
    if (bookIds.length === 0) {
      return { page, pageSize, total: 0, items: [] };
    }
  }

  const where = {
    decisionType: "PASS_FOREVER",
    scopeType: "GLOBAL",
    status: "SUBMITTED",
    ...(bookIds ? { bookId: { in: bookIds } } : {}),
  };

  const rows = await deps.decisionRepo.findMany({
    where,
    orderBy: [{ decidedAt: "desc" }, { createdAt: "desc" }],
    take: 10000,
  });

  const seen = new Set();
  const latest = [];
  for (const r of rows) {
    if (seen.has(r.bookId)) continue;
    seen.add(r.bookId);
    latest.push(r);
  }

  const allBookIds = latest.map((d) => d.bookId);
  const allBooks = await deps.bookRepo.findBooksByIds({ ids: allBookIds });
  const allBookMap = new Map(allBooks.map((b) => [b.id, b]));

  const isbnFilter = isbn ? isbn.toLowerCase() : null;
  const filteredByIsbn = isbnFilter
    ? latest.filter((d) => {
        const b = allBookMap.get(d.bookId);
        return b?.isbn?.toLowerCase().includes(isbnFilter);
      })
    : latest;

  const total = filteredByIsbn.length;
  const slice = filteredByIsbn.slice((page - 1) * pageSize, (page - 1) * pageSize + pageSize);

  const bookIdsForPage = slice.map((x) => x.bookId);
  const books = await deps.bookRepo.findBooksByIds({ ids: bookIdsForPage });
  const bookMap = new Map(books.map((b) => [b.id, b]));

  const items = slice.map((r) => {
    const b = bookMap.get(r.bookId);
    return {
      isbn: b?.isbn || "-",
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
        decisionType: r.decisionType,
        scopeType: r.scopeType,
        decidedBy: r.decidedBy,
        decidedAt: r.decidedAt,
        remark: r.remark,
      }
    };
  });

  return { page, pageSize, total, items };
}
