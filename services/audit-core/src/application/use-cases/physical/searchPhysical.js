export async function searchPhysical({ deps, req }) {
  const code = (req.body.code || "").toString().trim();
  if (!code) return { status: 400, body: { error: "code required" } };

  const isbn = code;

  const book = await deps.bookRepo.findBookByIsbn({ isbn });

  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const latestRecords = await deps.reviewRecordRepo.findManyWithTaskAndAttachments({
    where: {
      isbn,
      task: { taskType: "PHYSICAL" },
      createdAt: { gte: since }
    },
    orderBy: [{ createdAt: "desc" }],
    skip: 0,
    take: 20
  });

  const openTask = await deps.taskRepo.findFirstTask({
    where: {
      taskType: "PHYSICAL",
      isbn,
      status: { in: ["PENDING", "IN_PROGRESS"] }
    },
    orderBy: [{ createdAt: "desc" }]
  });

  let ensuredTask = openTask;
  if (!ensuredTask) {
    const latestDecision = await deps.decisionRepo.findLatestByIsbn({ isbn });
    const autoPass = !!(
      latestDecision &&
      latestDecision.decision === "PASS" &&
      latestDecision.passType === "PERMANENT"
    );

    ensuredTask = await deps.taskRepo.createTask({
      data: { taskType: "PHYSICAL", source: "PHYSICAL", status: autoPass ? "DONE" : "PENDING", isbn }
    });

    if (autoPass) {
      const record = await deps.recordRepo.createRecord({
        data: {
          taskId: ensuredTask.id,
          isbn,
          humanResult: "AUTO",
          decision: "PASS",
          passType: "PERMANENT",
          handleActions: {},
          sensitiveTerms: [],
          sensitiveReason: null,
          remark: "永久通过（系统自动放行）",
          reviewer: "SYSTEM",
        }
      });
      await deps.decisionRepo.createDecision({
        data: {
          isbn,
          decision: "PASS",
          passType: "PERMANENT",
          actions: {},
          remark: "永久通过（系统自动放行）",
          reviewer: "SYSTEM",
          recordId: record.id,
        }
      });
    }
  }

  return {
    status: 200,
    body: {
      book,
      openTask: ensuredTask ? { taskId: ensuredTask.id, status: ensuredTask.status } : null,
      latestRecords: latestRecords.map((r) => ({
        id: r.id,
        taskId: r.taskId,
        humanResult: r.humanResult,
        passType: r.passType,
        reviewer: r.reviewer,
        createdAt: r.createdAt,
        attachmentCount: r.attachments?.length || 0
      }))
    }
  };
}
