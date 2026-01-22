export async function listTenantTerms({ deps, req }) {
  const tenantId = req.user?.tenantId;
  if (!tenantId) {
    return { status: 401, error: { message: "Unauthorized", code: "UNAUTHORIZED" } };
  }

  const query = String(req.query.query || "").trim();
  const items = await deps.tenantTermRepo.findManyByTenant({ tenantId, query });

  return { ok: true, data: { items } };
}
