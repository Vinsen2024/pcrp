function normalizeConfigJson(configJson) {
  if (configJson === undefined || configJson === null) return "{}";
  if (typeof configJson === "string") return configJson;
  return JSON.stringify(configJson);
}

export async function updateTenantPattern({ deps, req }) {
  const tenantId = req.user?.tenantId;
  if (!tenantId) {
    return { status: 401, error: { message: "Unauthorized", code: "UNAUTHORIZED" } };
  }

  const id = Number(req.params.id);
  const existing = await deps.tenantPatternRepo.findFirstByTenantAndId({ tenantId, id });
  if (!existing) {
    return { status: 404, error: { message: "Pattern not found", code: "NOT_FOUND" } };
  }

  const { name, tag, type, enabled, score, configJson } = req.body || {};
  const item = await deps.tenantPatternRepo.updateById({
    id,
    data: {
      name: name !== undefined ? String(name).trim() : existing.name,
      tag: tag !== undefined ? String(tag).trim() : existing.tag,
      type: type !== undefined ? String(type).trim() : existing.type,
      enabled: enabled !== undefined ? Boolean(enabled) : existing.enabled,
      score: score !== undefined ? Number(score) : existing.score,
      configJson: configJson !== undefined ? normalizeConfigJson(configJson) : existing.configJson,
    },
  });

  return { ok: true, data: item };
}
