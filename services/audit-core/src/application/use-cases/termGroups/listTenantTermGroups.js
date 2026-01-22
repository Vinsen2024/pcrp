export async function listTenantTermGroups({ deps, req }) {
  const tenantId = req.user?.tenantId;
  if (!tenantId) {
    return { status: 401, error: { message: "Unauthorized", code: "UNAUTHORIZED" } };
  }

  const items = await deps.tenantTermGroupRepo.findManyByTenant({ tenantId });
  return { ok: true, data: { items } };
}
