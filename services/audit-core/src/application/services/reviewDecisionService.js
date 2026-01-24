function safeJsonParse(raw, fallback) {
  if (raw === null || raw === undefined || raw === "") return fallback;
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(String(raw));
  } catch (_err) {
    return fallback;
  }
}

export function parseScopeCustomerIds(raw) {
  const parsed = safeJsonParse(raw, []);
  return Array.isArray(parsed)
    ? parsed.map((v) => Number(v)).filter((v) => Number.isFinite(v))
    : [];
}

export function parseActionDetails(raw) {
  const parsed = safeJsonParse(raw, null);
  return parsed && typeof parsed === "object" ? parsed : null;
}

export function encodeJson(value) {
  if (value === null || value === undefined) return null;
  return JSON.stringify(value);
}

export async function recordDecisionHistory({ deps, decision, operation, operatedBy, reason }) {
  if (!decision) return null;
  const historyPayload = {
    decisionId: decision.id,
    taskId: decision.taskId,
    bookId: decision.bookId,
    decisionType: decision.decisionType,
    scopeType: decision.scopeType,
    scopeCustomerIds: decision.scopeCustomerIds,
    actionDetails: decision.actionDetails,
    remark: decision.remark ?? null,
    operation,
    operatedBy,
  };
  if (reason) {
    console.info("[decision:history]", { decisionId: decision.id, operation, reason });
  }
  return deps.decisionHistoryRepo.createHistory({ data: historyPayload });
}

export async function consumeDecisionIfNeeded({ deps, decisionId, reason, operatorId }) {
  const before = await deps.decisionRepo.findById({ id: decisionId });
  if (!before) return null;
  if (before.consumedAt) {
    console.info("[decision:consume:noop]", { decisionId, reason: reason || "UNKNOWN", operatorId: operatorId ?? null });
    return before;
  }
  const consumed = await deps.decisionRepo.markConsumedIfNeeded({ id: decisionId });
  console.info("[decision:consume]", { decisionId, reason: reason || "UNKNOWN", operatorId: operatorId ?? null });
  return consumed;
}

function matchCustomerScope(decision, customerId) {
  if (!customerId) return false;
  const scopeIds = parseScopeCustomerIds(decision.scopeCustomerIds);
  return scopeIds.includes(customerId);
}

export function validateDecisionPayload({ decisionType, scopeType, scopeCustomerIds, actionDetails }) {
  if (decisionType === "PASS_WITH_ACTION" && (!actionDetails || typeof actionDetails !== "object")) {
    return "PASS_WITH_ACTION requires actionDetails";
  }
  if (scopeType === "CUSTOMER") {
    const ids = Array.isArray(scopeCustomerIds) ? scopeCustomerIds : [];
    const normalized = ids.map((v) => Number(v)).filter((v) => Number.isFinite(v));
    if (normalized.length === 0) {
      return "scopeCustomerIds required for CUSTOMER scope";
    }
  }
  return null;
}

export async function resolveReusablePassForeverDecision({ deps, bookId, customerId }) {
  if (!bookId) return null;
  const candidates = await deps.decisionRepo.findPassForeverCandidates({ bookId });
  if (!candidates.length) return null;

  const global = candidates.find((d) => d.scopeType === "GLOBAL");
  if (global) return global;

  if (customerId) {
    const matched = candidates.find((d) => d.scopeType === "CUSTOMER" && matchCustomerScope(d, customerId));
    if (matched) return matched;
  }

  return null;
}

export async function maybeAutoApproveTask({ deps, task, customerId }) {
  if (!task?.bookId) return { task, autoApproved: false, decision: null };
  if (task.status === "AUTO_APPROVED") {
    return { task, autoApproved: true, decision: null };
  }
  if (task.status === "DONE") {
    return { task, autoApproved: false, decision: null };
  }
  const reusable = await resolveReusablePassForeverDecision({
    deps,
    bookId: task.bookId,
    customerId,
  });
  if (!reusable) return { task, autoApproved: false, decision: null };

  const updatedTask = await deps.taskRepo.updateTask({
    id: task.id,
    data: { status: "AUTO_APPROVED" },
  });
  await consumeDecisionIfNeeded({ deps, decisionId: reusable.id, reason: "AUTO_APPROVED", operatorId: null });
  return { task: updatedTask, autoApproved: true, decision: reusable };
}

export function toDecisionDto(decision) {
  if (!decision) return null;
  return {
    id: decision.id,
    taskId: decision.taskId,
    bookId: decision.bookId,
    decisionType: decision.decisionType,
    scopeType: decision.scopeType,
    scopeCustomerIds: parseScopeCustomerIds(decision.scopeCustomerIds),
    actionDetails: parseActionDetails(decision.actionDetails),
    remark: decision.remark,
    status: decision.status,
    decidedBy: decision.decidedBy,
    decidedAt: decision.decidedAt,
    consumedAt: decision.consumedAt,
    createdAt: decision.createdAt,
    updatedAt: decision.updatedAt,
  };
}

export function toDecisionHistoryDto(history) {
  return {
    id: history.id,
    decisionId: history.decisionId,
    taskId: history.taskId,
    bookId: history.bookId,
    decisionType: history.decisionType,
    scopeType: history.scopeType,
    scopeCustomerIds: parseScopeCustomerIds(history.scopeCustomerIds),
    actionDetails: parseActionDetails(history.actionDetails),
    remark: history.remark,
    operation: history.operation,
    operatedBy: history.operatedBy,
    operatedAt: history.operatedAt,
  };
}
