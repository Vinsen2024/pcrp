import { toInt } from "../../../shared/http/params.js";

export async function listSensitiveTerms({ deps, req }) {
  const category = (req.query.category || "").toString();
  const query = (req.query.query || "").toString();
  const enabled = req.query.enabled;
  const page = Math.max(1, toInt(req.query.page, 1));
  const pageSize = Math.min(100, Math.max(1, toInt(req.query.pageSize, 20)));

  const where = {
    AND: [
      category ? { category } : {},
      query ? { term: { contains: query } } : {},
      enabled === "true" ? { enabled: true } : {},
      enabled === "false" ? { enabled: false } : {},
    ],
  };

  const total = await deps.sensitiveTermRepo.count({ where });
  const items = await deps.sensitiveTermRepo.findMany({
    where,
    orderBy: [{ category: "asc" }, { term: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });

  return { page, pageSize, total, items };
}
