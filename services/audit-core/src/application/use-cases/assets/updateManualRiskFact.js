import {
  buildError,
  ensureTenant,
  parseTaskId,
  parseJsonField,
  readTaskIdFromRequest,
  validateTaskContext,
} from "./helpers.js";

function normalizeText(value) {
  if (value == null) return "";
  return String(value).trim();
}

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
    const assetTaskId = riskFact.taskId == null ? null : Number(riskFact.taskId);
    if (assetTaskId !== taskId) {
      return buildError("RISK_FACT_TASK_MISMATCH", "risk fact does not belong to task", {
        riskFactId: riskFact.id,
        taskId,
        riskFactTaskId: assetTaskId,
      });
    }
  }
  return null;
}

export async function updateManualRiskFact({ deps, req }) {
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

  const taskIdFromBody = parseTaskId(req.body?.taskId);
  const taskIdFromRequest = readTaskIdFromRequest(req);
  const taskId = Number.isFinite(taskIdFromBody) ? taskIdFromBody : taskIdFromRequest;
  const { error: taskError } = await validateTaskContext({
    taskRepo: deps.taskRepo,
    taskId,
    bookId,
    tenantId,
  });
  if (taskError) return taskError;

  const existing = await deps.riskFactRepo.findRiskFactById({ id: riskFactId });
  const matchError = ensureRiskFactMatch(existing, { tenantId, bookId, taskId });
  if (matchError) return matchError;

  if (existing.source !== "HUMAN") {
    return buildError("RISK_FACT_NOT_EDITABLE", "only manual risk facts can be edited", {
      riskFactId,
      source: existing.source,
    });
  }

  const termMain = normalizeText(req.body?.termMain);
  if (!termMain) {
    return buildError("TERM_REQUIRED", "termMain is required", { field: "termMain" });
  }

  const dimension = normalizeText(req.body?.dimension) || "TERM";
  const level = normalizeText(req.body?.level) || null;
  const note = normalizeText(req.body?.note) || null;

  const evidenceJson = parseJsonField(
    JSON.stringify({ dimension, note }),
    { field: "evidenceJson", required: true }
  );
  if (evidenceJson.error) return evidenceJson.error;

  const locationJson = parseJsonField(
    JSON.stringify({ source: "HUMAN", field: dimension }),
    { field: "locationJson", required: true }
  );
  if (locationJson.error) return locationJson.error;

  await deps.riskFactRepo.updateRiskFact({
    id: riskFactId,
    data: {
      source: "HUMAN_UPDATED",
      evidenceJson: existing.evidenceJson,
    },
  });

  const next = await deps.riskFactRepo.createRiskFact({
    data: {
      tenantId,
      bookId,
      taskId: taskId ?? null,
      source: "HUMAN",
      type: "TEXT",
      level: level || null,
      termMain,
      termCompanions: null,
      locationJson: locationJson.value,
      evidenceJson: evidenceJson.value,
      explainJson: null,
      createdBy: req.user?.id ?? null,
    },
  });

  return {
    ok: true,
    riskFact: next,
  };
}

export default updateManualRiskFact;
