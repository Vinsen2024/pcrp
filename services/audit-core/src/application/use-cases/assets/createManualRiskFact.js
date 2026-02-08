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

  const rawType = normalizeText(req.body?.type).toUpperCase();
  const type = rawType || "TEXT";
  if (!["TEXT", "IMAGE"].includes(type)) {
    return buildError("RISK_FACT_TYPE_INVALID", "type must be TEXT or IMAGE", { field: "type", value: type });
  }

  const termMain = normalizeText(req.body?.termMain);
  if (type === "TEXT" && !termMain) {
    return buildError("TERM_REQUIRED", "termMain is required", { field: "termMain" });
  }

  const dimension = normalizeText(req.body?.dimension) || "TERM";
  const level = normalizeText(req.body?.level) || null;
  const note = normalizeText(req.body?.note) || null;

  const evidencePayload = req.body?.evidenceJson ?? { dimension, note };
  const evidenceJson = parseJsonField(evidencePayload, { field: "evidenceJson", required: true });
  if (evidenceJson.error) return evidenceJson.error;

  const locationPayload = req.body?.locationJson
    ?? (type === "IMAGE"
      ? { source: "IMAGE", assetId: req.body?.assetId ?? null }
      : { source: "HUMAN", field: dimension });
  if (type === "IMAGE" && (!locationPayload || !locationPayload.assetId)) {
    return buildError("ASSET_ID_REQUIRED", "assetId is required for IMAGE risk facts", {
      field: "assetId",
      type,
    });
  }
  const locationJson = parseJsonField(locationPayload, { field: "locationJson", required: true });
  if (locationJson.error) return locationJson.error;

  const riskFact = await deps.riskFactRepo.createRiskFact({
    data: {
      tenantId,
      bookId,
      taskId: taskId ?? null,
      source: "HUMAN",
      type,
      level: level || null,
      termMain: termMain || null,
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
