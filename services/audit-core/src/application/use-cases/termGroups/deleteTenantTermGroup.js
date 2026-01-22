export async function deleteTenantTermGroup({ deps, req }) {
  const tenantId = req.user?.tenantId;
  if (!tenantId) {
    return { status: 401, error: { message: "Unauthorized", code: "UNAUTHORIZED" } };
  }

  const id = Number(req.params.id);
  const existing = await deps.tenantTermGroupRepo.findFirstByTenantAndId({ tenantId, id });
  if (!existing) {
    return { status: 404, error: { message: "Group not found", code: "NOT_FOUND" } };
  }

  await deps.tenantTermGroupRepo.deleteById({ id });
  return { ok: true, data: { id } };
}
