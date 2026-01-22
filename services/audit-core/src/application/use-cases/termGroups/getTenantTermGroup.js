export async function getTenantTermGroup({ deps, req }) {
  const tenantId = req.user?.tenantId;
  if (!tenantId) {
    return { status: 401, error: { message: "Unauthorized", code: "UNAUTHORIZED" } };
  }

  const id = Number(req.params.id);
  const item = await deps.tenantTermGroupRepo.findFirstByTenantAndIdWithMembers({ tenantId, id });
  if (!item) {
    return { status: 404, error: { message: "Group not found", code: "NOT_FOUND" } };
  }

  return { ok: true, data: item };
}
