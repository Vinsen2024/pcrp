import { encodeJson } from "../services/reviewDecisionService.js";

function mapDecisionType({ decision, passType }) {
  if (decision === "REJECT") return "REJECT";
  if (decision === "PASS_AFTER_HANDLE") return "PASS_WITH_ACTION";
  return passType === "PERMANENT" ? "PASS_FOREVER" : "PASS_ONCE";
}

export async function submitTaskReview({ deps, req }) {
  const { taskRepo, recordRepo, decisionRepo, signalRepo, attachmentRepo, auditLogRepo } = deps;
  const taskId = Number(req.params.taskId);
  const userIdRaw = req.user.id;
  const userId = Number(userIdRaw);
  const safeUserId = Number.isFinite(userId) ? userId : 0;

  const task = await taskRepo.findTaskById({ id: taskId });
  if (!task) return { status: 404, error: "task not found" };

  if (task.lockedBy && task.lockedBy !== userId) {
    return { status: 403, error: "not lock owner" };
  }

  const {
    machineResult,
    humanResult,
    decision,
    sensitiveReason,
    sensitiveTerms,
    sensitiveEntities,
    sensitiveTopics,
    handleActions,
    passType,
    remark,
    uploadSessionId
  } = req.body;

  if (!decision || !passType) {
    return { status: 400, error: "decision and passType are required" };
  }

  // humanResult becomes "risk level" in 2.0; keep optional for backward compatibility

  // minimal rule: if humanResult starts with BLACK or GRAY, require sensitiveReason
  if (humanResult && (String(humanResult).includes("BLACK") || String(humanResult).includes("GRAY")) && !sensitiveReason) {
    return { status: 400, error: "sensitiveReason required for BLACK/GRAY" };
  }

  const record = await recordRepo.createRecord({
    data: {
      taskId,
      isbn: task.isbn,
      machineResult: machineResult || task.machineResult,
      humanResult: humanResult || "",
      decision,
      sensitiveReason: sensitiveReason || null,
      sensitiveTerms: sensitiveTerms || [],
      sensitiveEntities: sensitiveEntities || [],
      sensitiveTopics: sensitiveTopics || [],
      handleActions: handleActions || {},
      passType,
      remark: remark || null,
      reviewer: String(userIdRaw)
    }
  });

  const ensuredBook = await deps.bookRepo.ensureBookByIsbn({ isbn: task.isbn });
  const decisionType = mapDecisionType({ decision, passType });
  const actionDetails =
    decisionType === "PASS_WITH_ACTION"
      ? handleActions && typeof handleActions === "object"
        ? handleActions
        : null
      : null;

  if (decisionType === "PASS_WITH_ACTION" && !actionDetails) {
    return { status: 400, error: "PASS_AFTER_HANDLE requires handleActions" };
  }

  await decisionRepo.createSubmitted({
    data: {
      taskId,
      bookId: ensuredBook.id,
      decisionType,
      scopeType: "GLOBAL",
      scopeCustomerIds: null,
      actionDetails: actionDetails ? encodeJson(actionDetails) : null,
      remark: remark || null,
      decidedBy: safeUserId,
      decidedAt: new Date(),
      consumedAt: null,
    },
  });

  // create risk signals (2.0)
  const signals = [];
  if (machineResult || task.machineResult) {
    signals.push({
      isbn: task.isbn,
      recordId: record.id,
      dimension: "MACHINE_RESULT",
      evidence: { raw: machineResult || task.machineResult },
      source: "machine"
    });
  }
  if (sensitiveReason) {
    signals.push({
      isbn: task.isbn,
      recordId: record.id,
      dimension: "SENSITIVE_REASON",
      evidence: { text: sensitiveReason },
      source: "human"
    });
  }
  if (Array.isArray(sensitiveTerms)) {
    for (const t of sensitiveTerms) {
      const term = (t && t.term) ? String(t.term) : String(t || "");
      if (!term) continue;
      signals.push({
        isbn: task.isbn,
        recordId: record.id,
        dimension: "SENSITIVE_TERM",
        evidence: t && t.term ? t : { term },
        source: "human"
      });
    }
  }
  if (Array.isArray(sensitiveEntities)) {
    for (const e of sensitiveEntities) {
      const type = e?.type ? String(e.type) : "";
      const value = e?.value ? String(e.value) : "";
      if (!type || !value) continue;
      signals.push({
        isbn: task.isbn,
        recordId: record.id,
        dimension: "SENSITIVE_ENTITY",
        evidence: { type, value },
        source: "human"
      });
    }
  }
  if (Array.isArray(sensitiveTopics)) {
    for (const t of sensitiveTopics) {
      const topic = t?.topic ? String(t.topic) : "";
      if (!topic) continue;
      signals.push({
        isbn: task.isbn,
        recordId: record.id,
        dimension: "SENSITIVE_TOPIC",
        evidence: { topic, note: t?.note ? String(t.note) : "" },
        source: "human"
      });
    }
  }
  if (signals.length) {
    await signalRepo.createSignals({ data: signals });
  }

  // attach session files to record if provided
  if (uploadSessionId) {
    const session = await attachmentRepo.findUploadSessionById({ id: uploadSessionId });
    if (session && session.boundTaskId === taskId) {
      await attachmentRepo.attachSessionToRecord({ uploadSessionId, recordId: record.id });
    }
  }

  await taskRepo.updateTask({
    id: taskId,
    data: {
      status: "DONE",
      lockedBy: null,
      lockedAt: null,
      machineResult: machineResult || task.machineResult,
      bookId: ensuredBook.id,
    }
  });

  await auditLogRepo.createAuditLog({
    data: {
      entityType: "ReviewTask",
      entityId: taskId,
      action: "SUBMIT",
      before: task,
      after: { status: "DONE" },
      operator: String(userIdRaw)
    }
  });

  return { ok: true, record: { id: record.id, taskId, isbn: task.isbn, decision: record.decision, humanResult: record.humanResult, reviewer: record.reviewer, createdAt: record.createdAt } };
}
