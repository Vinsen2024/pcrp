import { toInt } from "../../../shared/http/params.js";

export async function listMachineReviewFindings({ deps, req }) {
  const { machineReviewFindingRepo } = deps;
  const tenantId = Number(req?.user?.tenantId || 0);
  if (!tenantId) return { status: 400, error: "tenantId is required" };
  const taskId = toInt(req.query.taskId, null);
  const jobId = toInt(req.query.jobId, null);
  if (!taskId && !jobId) {
    return { status: 400, error: "taskId or jobId is required" };
  }

  const where = jobId ? { jobId, tenantId } : { taskId, tenantId };
  const findings = await machineReviewFindingRepo.findManyWithFeedbacks({
    where,
    orderBy: [{ createdAt: "desc" }],
  });

  const quarantined = deps?.prisma?.machineReviewDataQuarantine
    ? await deps.prisma.machineReviewDataQuarantine.findMany({
      where: { recordType: 'FINDING', recordId: { in: findings.map((item) => Number(item.id)).filter(Number.isFinite) } },
      select: { recordId: true },
    })
    : [];
  const quarantinedSet = new Set(quarantined.map((item) => Number(item.recordId)));
  const visibleFindings = findings.filter((item) => !quarantinedSet.has(Number(item.id)));

  const bundleIds = Array.from(new Set(visibleFindings.map((item) => String(item.bundleId || '')).filter(Boolean)));
  const bundles = bundleIds.length > 0
    ? await deps.prisma.ruleBundle.findMany({ where: { id: { in: bundleIds } }, select: { id: true, version: true } })
    : [];
  const bundleVersionMap = new Map(bundles.map((item) => [item.id, item.version]));

  const items = visibleFindings.map((f) => {
    const latestFeedback = f.feedbacks.sort((a, b) => b.createdAt - a.createdAt)[0];
    return {
      id: f.id,
      bundleId: f.bundleId || null,
      bundleVersion: f.bundleId ? bundleVersionMap.get(String(f.bundleId)) ?? null : null,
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
