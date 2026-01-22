function normalizeConfigJson(configJson) {
  if (configJson === undefined || configJson === null) return "{}";
  if (typeof configJson === "string") return configJson;
  return JSON.stringify(configJson);
}

export async function createTenantPattern({ deps, req }) {
  const tenantId = req.user?.tenantId;
  if (!tenantId) {
    return { status: 401, error: { message: "Unauthorized", code: "UNAUTHORIZED" } };
  }

  const { name, tag, type, enabled, score, configJson } = req.body || {};
  if (!name) return { status: 400, error: { message: "name is required", code: "VALIDATION_ERROR" } };
  if (!tag) return { status: 400, error: { message: "tag is required", code: "VALIDATION_ERROR" } };
  if (!type) return { status: 400, error: { message: "type is required", code: "VALIDATION_ERROR" } };
  if (!Number.isFinite(Number(score))) {
    return { status: 400, error: { message: "score is required", code: "VALIDATION_ERROR" } };
  }

  const item = await deps.tenantPatternRepo.create({
    data: {
      tenantId,
      name: String(name).trim(),
      tag: String(tag).trim(),
      type: String(type).trim(),
      enabled: enabled !== undefined ? Boolean(enabled) : true,
      score: Number(score),
      configJson: normalizeConfigJson(configJson),
    },
  });

  return { ok: true, data: item };
}
