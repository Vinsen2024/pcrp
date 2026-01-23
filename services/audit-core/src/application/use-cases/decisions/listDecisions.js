import { toInt } from "../../../shared/http/params.js";

export async function listDecisions({ deps, req }) {
  const isbn = (req.query.isbn || "").toString();
  const page = Math.max(1, toInt(req.query.page, 1));
  const pageSize = Math.min(100, Math.max(1, toInt(req.query.pageSize, 20)));

  const where = {
    ...(isbn ? { isbn: { contains: isbn } } : {}),
  };

  const total = await deps.decisionRepo.count({ where });
  const items = await deps.decisionRepo.findMany({
    where,
    orderBy: [{ createdAt: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      id: true,
      isbn: true,
      decision: true,
      passType: true,
      actions: true,
      remark: true,
      reviewer: true,
      recordId: true,
      createdAt: true,
    },
  });

  return { page, pageSize, total, items };
}
