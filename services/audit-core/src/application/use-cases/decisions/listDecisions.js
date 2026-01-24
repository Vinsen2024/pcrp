import { toInt } from "../../../shared/http/params.js";
import { toDecisionDto } from "../../services/reviewDecisionService.js";

export async function listDecisions({ deps, req }) {
  const isbn = (req.query.isbn || "").toString();
  const page = Math.max(1, toInt(req.query.page, 1));
  const pageSize = Math.min(100, Math.max(1, toInt(req.query.pageSize, 20)));

  let where = {};
  if (isbn) {
    const matchedBooks = await deps.bookRepo.findBooksByIsbns({ isbns: [isbn] });
    const ids = matchedBooks.map((b) => b.id);
    if (ids.length === 0) {
      return { page, pageSize, total: 0, items: [] };
    }
    where = { bookId: { in: ids } };
  }

  const total = await deps.decisionRepo.count({ where });
  const rows = await deps.decisionRepo.findMany({
    where,
    orderBy: [{ decidedAt: "desc" }, { createdAt: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });

  const bookIds = [...new Set(rows.map((d) => d.bookId))];
  const books = await deps.bookRepo.findBooksByIds({ ids: bookIds });
  const bookMap = new Map(books.map((b) => [b.id, b]));

  const items = rows.map((row) => ({
    ...toDecisionDto(row),
    isbn: bookMap.get(row.bookId)?.isbn || "-",
  }));

  return { page, pageSize, total, items };
}
