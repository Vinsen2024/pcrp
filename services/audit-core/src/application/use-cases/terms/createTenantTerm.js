export async function createTenantTerm({ deps, req }) {
  const tenantId = req.user?.tenantId;
  if (!tenantId) {
    return { status: 401, error: { message: "Unauthorized", code: "UNAUTHORIZED" } };
  }

  const { text } = req.body || {};
  if (!text) {
    return { status: 400, error: { message: "text is required", code: "VALIDATION_ERROR" } };
  }

  const item = await deps.tenantTermRepo.create({
    data: {
      tenantId,
      text: String(text).trim(),
    },
    select: { id: true, text: true },
  });

  return { ok: true, data: item };
}
