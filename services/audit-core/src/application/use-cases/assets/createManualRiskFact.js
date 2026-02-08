import { buildError, ensureTenant, parseTaskId, parseJsonField, validateTaskContext } from "./helpers.js";

function normalizeText(value) {
  if (value == null) return "";
  return String(value).trim();
}

export async function createManualRiskFact({ deps, req }) {
  const { tenantId, error: tenantError } = ensureTenant(req);
  if (tenantError) return tenantError;

  const bookId = String(req.params.bookId || "").trim();
  if (!bookId) {
    return buildError("BOOK_ID_REQUIRED", "bookId is required", { param: "bookId" });
  }

  const taskId = parseTaskId(req.body?.taskId);
  const { error: taskError } = await validateTaskContext({
    taskRepo: deps.taskRepo,
    taskId,
    bookId,
    tenantId,
  });
  if (taskError) return taskError;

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

  const riskFact = await deps.riskFactRepo.createRiskFact({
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
    riskFact,
  };
}

export default createManualRiskFact;
