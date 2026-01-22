export async function updateSensitiveTerm({ deps, req }) {
  const id = Number(req.params.id);
  const { term, category, version, enabled } = req.body || {};

  const item = await deps.sensitiveTermRepo.findUniqueById({ id });
  if (!item) return { status: 404, error: "term not found" };

  const updated = await deps.sensitiveTermRepo.updateById({
    id,
    data: {
      term: term !== undefined ? String(term).trim() : item.term,
      category: category !== undefined ? String(category).trim() : item.category,
      version: version !== undefined ? (version ? String(version).trim() : null) : item.version,
      enabled: enabled !== undefined ? Boolean(enabled) : item.enabled,
    },
  });

  return { ok: true, item: updated };
}
