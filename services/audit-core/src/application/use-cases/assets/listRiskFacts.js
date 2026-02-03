import { buildError, ensureTenant, parseTaskId, validateTaskContext } from "./helpers.js";

function parseRiskFact(riskFact) {
  const parseMaybeJson = (value) => {
    if (!value) return null;
    try {
      return JSON.parse(value);
    } catch (_error) {
      return null;
    }
  };
  return {
    ...riskFact,
    locationJson: parseMaybeJson(riskFact.locationJson),
    evidenceJson: parseMaybeJson(riskFact.evidenceJson),
    explainJson: parseMaybeJson(riskFact.explainJson),
    termCompanions: parseMaybeJson(riskFact.termCompanions),
  };
}

export async function listRiskFacts({ deps, req }) {
  const { tenantId, error: tenantError } = ensureTenant(req);
  if (tenantError) return tenantError;

  const bookId = String(req.params.bookId || "").trim();
  if (!bookId) {
    return buildError("BOOK_ID_REQUIRED", "bookId is required", { param: "bookId" });
  }

  const taskId = parseTaskId(req.query.taskId);
  const { error: taskError } = await validateTaskContext({
    taskRepo: deps.taskRepo,
    taskId,
    bookId,
    tenantId,
  });
  if (taskError) return taskError;

  const riskFacts = await deps.riskFactRepo.findRiskFacts({
    tenantId,
    bookId,
    taskId: taskId ?? null,
  });

  const visibleRiskFacts = riskFacts.filter(
    (fact) => fact.source !== "HUMAN_DELETED" && fact.source !== "HUMAN_UPDATED"
  );

  return {
    ok: true,
    riskFacts: visibleRiskFacts.map(parseRiskFact),
  };
}

export default listRiskFacts;
