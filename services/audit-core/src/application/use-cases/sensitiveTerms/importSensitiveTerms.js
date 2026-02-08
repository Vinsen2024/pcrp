function parseTerms(text) {
  return Array.from(
    new Set(
      String(text || "")
        .split(/[\n\r,;]+/)
        .map((t) => t.trim())
        .filter(Boolean)
    )
  );
}

export async function importSensitiveTerms({ deps, req }) {
  const { dimension, version, text } = req.body || {};
  if (!dimension || !text) {
    return { status: 400, error: "dimension and text are required" };
  }

  const terms = parseTerms(text);
  if (terms.length === 0) {
    return { status: 400, error: "no valid terms" };
  }

  const data = terms.map((term) => ({
    term,
    dimension: String(dimension).trim(),
    version: version ? String(version).trim() : null,
    enabled: true,
  }));

  await deps.sensitiveTermRepo.createMany({ data });

  return { ok: true, count: data.length };
}
