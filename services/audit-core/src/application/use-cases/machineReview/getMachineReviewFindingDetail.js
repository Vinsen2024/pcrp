import { toInt } from "../../../shared/http/params.js";

function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}

function pickLocationFromHit(hit) {
  const locator = asObject(hit?.locator);
  const location = asObject(locator?.location);
  return {
    chapter: location?.chapter != null ? String(location.chapter) : null,
    page: location?.page != null ? String(location.page) : null,
    paragraph: location?.paragraph != null ? String(location.paragraph) : null,
  };
}

function pickOffsetFromHit(hit) {
  const locator = asObject(hit?.locator);
  const offset = asObject(locator?.offset);
  if (Number.isFinite(Number(offset?.startOffset)) && Number.isFinite(Number(offset?.endOffset))) {
    return {
      offsetStart: Number(offset.startOffset),
      offsetEnd: Number(offset.endOffset),
    };
  }

  const span = asObject(locator?.span);
  if (Number.isFinite(Number(span?.start)) && Number.isFinite(Number(span?.end))) {
    return {
      offsetStart: Number(span.start),
      offsetEnd: Number(span.end),
    };
  }

  return {
    offsetStart: null,
    offsetEnd: null,
  };
}

function buildExplainContextFromHit(hit) {
  const listEvidence = asObject(hit?.listEvidence);
  if (listEvidence) {
    return JSON.stringify({
      authoritativeRule: listEvidence.authoritativeRule === true,
      listType: listEvidence.listType ?? null,
      decisionSemantic: listEvidence.effect ?? null,
      matchKey: listEvidence.matchKey ?? null,
      source: listEvidence.source ?? null,
      listId: listEvidence.listId ?? null,
      groupId: listEvidence.groupId ?? null,
      itemId: listEvidence.itemId ?? null,
    });
  }

  const matrixEvidence = asObject(hit?.matrixEvidence);
  if (matrixEvidence) {
    return JSON.stringify({
      elements: matrixEvidence.elements ?? { anchors: [], contexts: [] },
      relation: matrixEvidence.relation ?? null,
      conditions: matrixEvidence.conditions ?? null,
    });
  }

  const locator = asObject(hit?.locator);
  if (typeof locator?.snippet === "string" && locator.snippet) {
    return locator.snippet;
  }

  return null;
}

function pickPreferredExplainFields(finding) {
  const normalization = asObject(finding?.normalizationJson);
  const hit = asObject(normalization?.hit);
  if (!hit) {
    return {
      context: finding.context,
      chapter: finding.chapter,
      page: finding.page,
      paragraph: finding.paragraph,
      offsetStart: finding.offsetStart,
      offsetEnd: finding.offsetEnd,
    };
  }

  const location = pickLocationFromHit(hit);
  const offsets = pickOffsetFromHit(hit);
  const contextFromHit = buildExplainContextFromHit(hit);

  return {
    context: contextFromHit ?? finding.context,
    chapter: location.chapter ?? finding.chapter,
    page: location.page ?? finding.page,
    paragraph: location.paragraph ?? finding.paragraph,
    offsetStart: offsets.offsetStart ?? finding.offsetStart,
    offsetEnd: offsets.offsetEnd ?? finding.offsetEnd,
  };
}

export async function getMachineReviewFindingDetail({ deps, req }) {
  const findingId = toInt(req.params?.id, null);
  if (!findingId) {
    return { status: 400, error: "id is required" };
  }

  const finding = await deps.machineReviewFindingRepo.findById({ id: findingId });
  if (!finding) {
    return { status: 404, error: "finding not found" };
  }

  const preferredExplain = pickPreferredExplainFields(finding);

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
      context: preferredExplain.context,
      chapter: preferredExplain.chapter,
      page: preferredExplain.page,
      paragraph: preferredExplain.paragraph,
      offsetStart: preferredExplain.offsetStart,
      offsetEnd: preferredExplain.offsetEnd,
      normalizationJson: finding.normalizationJson ?? null,
      ruleId: finding.ruleId ?? null,
      ruleType: finding.ruleType ?? null,
      rulesetHash: finding.rulesetHash ?? null,
      createdAt: finding.createdAt,
      job: finding.job
        ? {
            id: finding.job.id,
            effectiveAt: finding.job.effectiveAt ?? null,
            rulesetHash: finding.job.rulesetHash ?? null,
          }
        : null,
    },
  };
}
