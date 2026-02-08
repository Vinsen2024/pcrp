export async function createSensitiveTerm({ deps, req }) {
  const { term, dimension, version, enabled } = req.body || {};
  if (!term || !dimension) {
    return { status: 400, error: "term and dimension are required" };
  }

  const item = await deps.sensitiveTermRepo.create({
    data: {
      term: String(term).trim(),
      dimension: String(dimension).trim(),
      version: version ? String(version).trim() : null,
      enabled: enabled !== undefined ? Boolean(enabled) : true,
    },
  });

  return { ok: true, item };
}
