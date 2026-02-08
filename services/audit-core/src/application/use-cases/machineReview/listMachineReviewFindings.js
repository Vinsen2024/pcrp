import { toInt } from "../../../shared/http/params.js";

export async function listMachineReviewFindings({ deps, req }) {
  const { machineReviewFindingRepo } = deps;
  const taskId = toInt(req.query.taskId, null);
  const jobId = toInt(req.query.jobId, null);
  if (!taskId && !jobId) {
    return { status: 400, error: "taskId or jobId is required" };
  }

  const where = jobId ? { jobId } : { taskId };
  const findings = await machineReviewFindingRepo.findManyWithFeedbacks({
    where,
    orderBy: [{ createdAt: "desc" }],
  });

  const items = findings.map((f) => {
    const latestFeedback = f.feedbacks.sort((a, b) => b.createdAt - a.createdAt)[0];
    return {
      id: f.id,
      jobId: f.jobId,
      taskId: f.taskId,
      source: f.source,
      field: f.field,
      dimension: f.dimension,
      term: f.term,
      variant: f.variant,
      context: f.context,
      chapter: f.chapter,
      page: f.page,
      paragraph: f.paragraph,
      offsetStart: f.offsetStart,
      offsetEnd: f.offsetEnd,
      createdAt: f.createdAt,
      feedback: latestFeedback
        ? {
            id: latestFeedback.id,
            reviewer: latestFeedback.reviewer,
            status: latestFeedback.status,
            note: latestFeedback.note,
            createdAt: latestFeedback.createdAt,
          }
        : null,
    };
  });

  return { items };
}
