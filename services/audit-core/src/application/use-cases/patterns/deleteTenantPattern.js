export async function deleteTenantPattern({ deps, req }) {
  const tenantId = req.user?.tenantId;
  if (!tenantId) {
    return { status: 401, error: { message: "Unauthorized", code: "UNAUTHORIZED" } };
  }

  const id = Number(req.params.id);
  const existing = await deps.tenantPatternRepo.findFirstByTenantAndId({ tenantId, id });
  if (!existing) {
    return { status: 404, error: { message: "Pattern not found", code: "NOT_FOUND" } };
  }

  await deps.tenantPatternRepo.deleteById({ id });
  return { ok: true, data: { id } };
}
