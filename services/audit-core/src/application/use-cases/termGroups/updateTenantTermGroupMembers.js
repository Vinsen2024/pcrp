export async function updateTenantTermGroupMembers({ deps, req }) {
  const tenantId = req.user?.tenantId;
  if (!tenantId) {
    return { status: 401, error: { message: "Unauthorized", code: "UNAUTHORIZED" } };
  }

  const groupId = Number(req.params.id);
  const { termId, action } = req.body || {};
  if (!termId) {
    return { status: 400, error: { message: "termId is required", code: "VALIDATION_ERROR" } };
  }
  if (!["add", "remove"].includes(action)) {
    return { status: 400, error: { message: "action must be add or remove", code: "VALIDATION_ERROR" } };
  }

  const group = await deps.tenantTermGroupRepo.findFirstByTenantAndId({ tenantId, id: groupId });
  if (!group) {
    return { status: 404, error: { message: "Group not found", code: "NOT_FOUND" } };
  }

  const term = await deps.tenantTermRepo.findFirstByTenantAndId({ tenantId, id: Number(termId) });
  if (!term) {
    return { status: 404, error: { message: "Term not found", code: "NOT_FOUND" } };
  }

  if (action === "add") {
    await deps.tenantTermGroupRepo.upsertMember({ groupId, termId: term.id });
  } else {
    await deps.tenantTermGroupRepo.deleteMember({ groupId, termId: term.id });
  }

  const item = await deps.tenantTermGroupRepo.findFirstByTenantAndIdWithMembers({
    tenantId,
    id: groupId,
  });

  return { ok: true, data: item };
}
