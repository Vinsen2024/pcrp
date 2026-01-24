import {
  encodeJson,
  validateDecisionPayload,
} from "../../services/reviewDecisionService.js";

export function decisionLockedError() {
  return {
    status: 409,
    body: {
      message: "Decision has been consumed and cannot be modified",
      error: {
        code: "DECISION_LOCKED",
        message: "Decision has been consumed and cannot be modified",
      },
    },
  };
}

export function parseCustomerId(value) {
  if (value === undefined || value === null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseUserId(req) {
  const raw = req?.user?.id;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function ensureTaskWithBook({ deps, taskId }) {
  const task = await deps.taskRepo.findTaskById({ id: taskId });
  if (!task) return null;
  const ensuredBook = await deps.bookRepo.ensureBookByIsbn({ isbn: task.isbn });
  if (task.bookId === ensuredBook.id) {
    return { task, book: ensuredBook };
  }
  const updatedTask = await deps.taskRepo.updateTask({
    id: task.id,
    data: { bookId: ensuredBook.id },
  });
  return { task: updatedTask, book: ensuredBook };
}

export function buildDecisionData({ payload, bookId, taskId }) {
  if (!payload?.decisionType || !payload?.scopeType) {
    return { error: "decisionType and scopeType are required" };
  }

  const scopeCustomerIds = Array.isArray(payload.scopeCustomerIds)
    ? payload.scopeCustomerIds.map((v) => Number(v)).filter((v) => Number.isFinite(v))
    : [];

  const actionDetails = payload.actionDetails && typeof payload.actionDetails === "object"
    ? payload.actionDetails
    : null;

  const validationError = validateDecisionPayload({
    decisionType: payload.decisionType,
    scopeType: payload.scopeType,
    scopeCustomerIds,
    actionDetails,
  });

  if (validationError) {
    return { error: validationError };
  }

  return {
    data: {
      taskId,
      bookId,
      decisionType: payload.decisionType,
      scopeType: payload.scopeType,
      scopeCustomerIds: payload.scopeType === "CUSTOMER" ? encodeJson(scopeCustomerIds) : null,
      actionDetails: actionDetails ? encodeJson(actionDetails) : null,
      remark: payload.remark ? String(payload.remark) : null,
    },
  };
}
