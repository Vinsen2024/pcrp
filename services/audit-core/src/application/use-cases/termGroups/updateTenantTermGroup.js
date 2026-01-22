export async function updateTenantTermGroup({ deps, req }) {
  const tenantId = req.user?.tenantId;
  if (!tenantId) {
    return { status: 401, error: { message: "Unauthorized", code: "UNAUTHORIZED" } };
  }

  const id = Number(req.params.id);
  const existing = await deps.tenantTermGroupRepo.findFirstByTenantAndId({ tenantId, id });
  if (!existing) {
    return { status: 404, error: { message: "Group not found", code: "NOT_FOUND" } };
  }

  const { name, description } = req.body || {};
  const item = await deps.tenantTermGroupRepo.updateById({
    id,
    data: {
      name: name !== undefined ? String(name).trim() : existing.name,
      description: description !== undefined
        ? (description ? String(description).trim() : null)
        : existing.description,
    },
  });

  return { ok: true, data: item };
}
