import { buildError, ensureTenant, readTaskIdFromRequest } from "./helpers.js";

function ensureRiskFactMatch(riskFact, { tenantId, bookId, taskId }) {
  if (!riskFact || riskFact.tenantId !== tenantId) {
    return buildError("RISK_FACT_NOT_FOUND", "risk fact not found", { riskFactId: riskFact?.id }, 404);
  }
  if (String(riskFact.bookId) !== String(bookId)) {
    return buildError("RISK_FACT_BOOK_MISMATCH", "risk fact does not belong to book", {
      riskFactId: riskFact.id,
      bookId,
    });
  }
  if (taskId != null) {
    const riskTaskId = riskFact.taskId == null ? null : Number(riskFact.taskId);
    if (riskTaskId !== taskId) {
      return buildError("RISK_FACT_TASK_MISMATCH", "risk fact does not belong to task", {
        riskFactId: riskFact.id,
        taskId,
        riskFactTaskId: riskTaskId,
      });
    }
  }
  return null;
}

export async function deleteManualRiskFact({ deps, req }) {
  const { tenantId, error: tenantError } = ensureTenant(req);
  if (tenantError) return tenantError;

  const bookId = String(req.params.bookId || "").trim();
  if (!bookId) {
    return buildError("BOOK_ID_REQUIRED", "bookId is required", { param: "bookId" });
  }

  const riskFactId = String(req.params.riskFactId || "").trim();
  if (!riskFactId) {
    return buildError("RISK_FACT_ID_REQUIRED", "riskFactId is required", { param: "riskFactId" });
  }

  const taskId = readTaskIdFromRequest(req);

  const existing = await deps.riskFactRepo.findRiskFactById({ id: riskFactId });
  const matchError = ensureRiskFactMatch(existing, { tenantId, bookId, taskId });
  if (matchError) return matchError;

  if (existing.source !== "HUMAN") {
    return buildError("RISK_FACT_NOT_EDITABLE", "only manual risk facts can be deleted", {
      riskFactId,
      source: existing.source,
    });
  }

  const deleted = await deps.riskFactRepo.updateRiskFact({
    id: riskFactId,
    data: {
      source: "HUMAN_DELETED",
    },
  });

  return {
    ok: true,
    riskFact: deleted,
  };
}

export default deleteManualRiskFact;
