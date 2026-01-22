export async function getDicts({ deps, req }) {
  const typesStr = (req.query.types || "").toString();
  const types = typesStr.split(",").map((s) => s.trim()).filter(Boolean);
  if (types.length === 0) {
    return {};
  }

  const items = await deps.dictRepo.findEnabledByTypes({ types });

  const grouped = {};
  for (const t of types) grouped[t] = [];
  for (const it of items) {
    if (!grouped[it.dictType]) grouped[it.dictType] = [];
    grouped[it.dictType].push({ code: it.code, name: it.name, sort: it.sort });
  }

  return grouped;
}
