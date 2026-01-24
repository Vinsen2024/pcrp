import { buildError, ensureTenant, parseOptionalInt } from "../assets/helpers.js";

export async function listDecisionEvents({ deps, req }) {
  const { tenantId, error: tenantError } = ensureTenant(req);
  if (tenantError) return tenantError;
  const bookId = parseOptionalInt(req.params.bookId);
  if (!Number.isFinite(bookId)) {
    return buildError("BOOK_ID_INVALID", "bookId must be a number", { bookId: req.params.bookId });
  }
  const taskId = parseOptionalInt(req.query.taskId);
  if (taskId != null && !Number.isFinite(taskId)) {
    return buildError("TASK_ID_INVALID", "taskId must be a number", { taskId: req.query.taskId });
  }
  const items = await deps.reviewDecisionEventRepo.listEvents({
    tenantId,
    bookId,
    taskId,
    kind: req.query.kind,
    limit: req.query.limit,
  });
  return {
    status: 200,
    body: {
      ok: true,
      items,
    },
  };
}

export default listDecisionEvents;
