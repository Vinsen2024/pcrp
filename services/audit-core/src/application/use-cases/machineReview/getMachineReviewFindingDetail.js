import { toInt } from "../../../shared/http/params.js";

export async function getMachineReviewFindingDetail({ deps, req }) {
  const findingId = toInt(req.params?.id, null);
  if (!findingId) {
    return { status: 400, error: "id is required" };
  }

  const finding = await deps.machineReviewFindingRepo.findById({ id: findingId });
  if (!finding) {
    return { status: 404, error: "finding not found" };
  }

  return {
    item: {
      id: finding.id,
      jobId: finding.jobId,
      taskId: finding.taskId,
      source: finding.source,
      field: finding.field,
      dimension: finding.dimension,
      term: finding.term,
      variant: finding.variant,
      context: finding.context,
      chapter: finding.chapter,
      page: finding.page,
      paragraph: finding.paragraph,
      offsetStart: finding.offsetStart,
      offsetEnd: finding.offsetEnd,
      normalizationJson: finding.normalizationJson ?? null,
      createdAt: finding.createdAt,
    },
  };
}
