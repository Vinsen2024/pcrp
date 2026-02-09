export async function rejectPendingElement({ deps, actor, id, note }) {
  const tenantId = actor?.tenantId;
  if (!tenantId) {
    const error = new Error("tenantId is required");
    error.status = 400;
    throw error;
  }
  const pending = await deps.sensitivePendingRepo.findById({ tenantId, id });
  if (!pending) {
    const error = new Error("pending item not found");
    error.status = 404;
    throw error;
  }
  if (pending.status !== "PENDING") {
    const error = new Error("pending item already processed");
    error.status = 409;
    throw error;
  }
  await deps.sensitivePendingRepo.updateStatus({
    tenantId,
    id,
    status: "REJECTED",
    reviewedBy: actor?.id,
    reviewNote: note == null ? null : String(note),
  });
  return { ok: true };
}

export default rejectPendingElement;
