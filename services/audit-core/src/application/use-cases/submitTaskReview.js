export async function submitTaskReview({ prisma, req }) {
  const taskId = Number(req.params.taskId);
  const userId = String(req.user.id);

  const task = await prisma.reviewTask.findUnique({ where: { id: taskId } });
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

  const record = await prisma.reviewRecord.create({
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
      reviewer: userId
    }
  });

  // create canonical decision for this ISBN (2.0)
  await prisma.reviewDecision.create({
    data: {
      isbn: task.isbn,
      decision,
      passType,
      actions: handleActions || {},
      remark: remark || null,
      reviewer: userId,
      recordId: record.id
    }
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
    await prisma.riskSignal.createMany({ data: signals });
  }

  // attach session files to record if provided
  if (uploadSessionId) {
    const session = await prisma.uploadSession.findUnique({ where: { id: uploadSessionId } });
    if (session && session.boundTaskId === taskId) {
      await prisma.reviewAttachment.updateMany({
        where: { uploadSessionId, recordId: null },
        data: { recordId: record.id }
      });
    }
  }

  await prisma.reviewTask.update({
    where: { id: taskId },
    data: { status: "DONE", lockedBy: null, lockedAt: null, machineResult: machineResult || task.machineResult }
  });

  await prisma.auditLog.create({
    data: {
      entityType: "ReviewTask",
      entityId: taskId,
      action: "SUBMIT",
      before: task,
      after: { status: "DONE" },
      operator: userId
    }
  });

  return { ok: true, record: { id: record.id, taskId, isbn: task.isbn, decision: record.decision, humanResult: record.humanResult, reviewer: record.reviewer, createdAt: record.createdAt } };
}
