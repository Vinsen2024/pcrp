export async function createSensitiveTerm({ deps, req }) {
  const { term, category, version, enabled } = req.body || {};
  if (!term || !category) {
    return { status: 400, error: "term and category are required" };
  }

  const item = await deps.sensitiveTermRepo.create({
    data: {
      term: String(term).trim(),
      category: String(category).trim(),
      version: version ? String(version).trim() : null,
      enabled: enabled !== undefined ? Boolean(enabled) : true,
    },
  });

  return { ok: true, item };
}
