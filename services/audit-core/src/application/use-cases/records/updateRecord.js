export async function updateRecord({ deps, req }) {
  const recordId = Number(req.params.recordId);
  const operator = req.user?.username;
  const role = req.user?.role;
  if (!operator) return { status: 401, error: "unauthorized" };

  const before = await deps.reviewRecordRepo.findUniqueWithTask({ id: recordId });
  if (!before) return { status: 404, error: "record not found" };
  if (role !== "ADMIN" && before.reviewer !== operator) {
    return { status: 403, error: "forbidden" };
  }

  const {
    humanResult,
    decision,
    sensitiveReason,
    sensitiveTerms,
    sensitiveEntities,
    handleActions,
    passType,
    remark,
    updateReason,
  } = req.body;
  if (!updateReason || String(updateReason).trim().length < 2) {
    return { status: 400, error: "updateReason required" };
  }

  const after = await deps.reviewRecordRepo.updateById({
    id: recordId,
    data: {
      humanResult: humanResult ?? before.humanResult,
      decision: decision ?? before.decision,
      sensitiveReason: sensitiveReason ?? before.sensitiveReason,
      sensitiveTerms: sensitiveTerms ?? before.sensitiveTerms,
      sensitiveEntities: sensitiveEntities ?? before.sensitiveEntities,
      handleActions: handleActions ?? before.handleActions,
      passType: passType ?? before.passType,
      remark: remark ?? before.remark,
    },
  });

  const linked = await deps.decisionRepo.findFirstByRecordId({ recordId });
  if (linked) {
    await deps.decisionRepo.updateById({
      id: linked.id,
      data: {
        decision: decision ?? linked.decision,
        passType: passType ?? linked.passType,
        actions: handleActions ?? linked.actions,
        remark: remark ?? linked.remark,
      }
    });
  }

  await deps.auditLogRepo.createAuditLog({
    data: {
      entityType: "ReviewRecord",
      entityId: recordId,
      action: "UPDATE",
      before,
      after,
      reason: String(updateReason),
      operator,
    },
  });

  return { ok: true };
}
