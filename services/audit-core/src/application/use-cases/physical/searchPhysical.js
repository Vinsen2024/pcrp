import {
  consumeDecisionIfNeeded,
  resolveReusablePassForeverDecision,
} from "../../services/reviewDecisionService.js";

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
      status: { in: ["PENDING", "IN_PROGRESS", "AUTO_APPROVED"] }
    },
    orderBy: [{ createdAt: "desc" }]
  });

  let ensuredTask = openTask;
  if (!ensuredTask) {
    const ensuredBook = await deps.bookRepo.ensureBookByIsbn({ isbn, title: book?.title });
    const reusableDecision = await resolveReusablePassForeverDecision({
      deps,
      bookId: ensuredBook.id,
      customerId: null,
    });
    const autoPass = Boolean(reusableDecision);

    ensuredTask = await deps.taskRepo.createTask({
      data: {
        taskType: "PHYSICAL",
        source: "PHYSICAL",
        status: autoPass ? "AUTO_APPROVED" : "PENDING",
        isbn,
        bookId: ensuredBook.id,
      }
    });

    if (autoPass) {
      await consumeDecisionIfNeeded({ deps, decisionId: reusableDecision.id, reason: "AUTO_APPROVED" });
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
