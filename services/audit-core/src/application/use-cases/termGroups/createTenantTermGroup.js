export async function createTenantTermGroup({ deps, req }) {
  const tenantId = req.user?.tenantId;
  if (!tenantId) {
    return { status: 401, error: { message: "Unauthorized", code: "UNAUTHORIZED" } };
  }

  const { name, description } = req.body || {};
  if (!name) {
    return { status: 400, error: { message: "name is required", code: "VALIDATION_ERROR" } };
  }

  const item = await deps.tenantTermGroupRepo.create({
    data: {
      tenantId,
      name: String(name).trim(),
      description: description ? String(description).trim() : null,
    },
  });

  return { ok: true, data: item };
}
