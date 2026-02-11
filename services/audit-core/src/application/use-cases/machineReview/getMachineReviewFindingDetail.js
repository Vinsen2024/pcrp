import { toInt } from "../../../shared/http/params.js";
import { normalizeLegacyElementRefs } from "../../../domain/machineReview/elementRef.js";

function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}

function normalizeListType(raw) {
  const value = typeof raw === "string" ? raw.trim().toUpperCase() : "";
  if (value === "BLACK" || value === "BLACKLIST") return "BLACKLIST";
  if (value === "WHITE" || value === "WHITELIST") return "WHITELIST";
  return null;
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
  const ruleEvidence = asObject(hit?.ruleEvidence);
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
      ruleEvidence,
    });
  }

  const matrixEvidence = asObject(hit?.matrixEvidence);
  if (matrixEvidence) {
    const matrixElements = asObject(matrixEvidence.elements);
    const anchors = normalizeLegacyElementRefs(matrixElements?.anchors, "TERM");
    const contexts = normalizeLegacyElementRefs(matrixElements?.contexts, "TERM");
    return JSON.stringify({
      elements: { anchors, contexts },
      relation: matrixEvidence.relation ?? null,
      conditions: matrixEvidence.conditions ?? null,
      ruleEvidence,
    });
  }

  if (ruleEvidence) {
    return JSON.stringify({ ruleEvidence });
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

function extractListEvidenceFromFinding(finding) {
  const normalization = asObject(finding?.normalizationJson);
  const hit = asObject(normalization?.hit);
  const listEvidence = asObject(hit?.listEvidence);
  if (listEvidence) {
    return {
      listType: normalizeListType(listEvidence.listType),
      raw: listEvidence,
      hitEvidencePresent: true,
    };
  }

  const ruleEvidence = asObject(hit?.ruleEvidence);
  if (ruleEvidence && String(ruleEvidence.ruleType || "").toUpperCase() === "LIST") {
    return {
      listType: normalizeListType(ruleEvidence.listType),
      raw: ruleEvidence,
      hitEvidencePresent: true,
    };
  }

  const fallbackType = normalizeListType(finding?.context);
  return {
    listType: fallbackType,
    raw: null,
    hitEvidencePresent: false,
  };
}

async function loadSiblingFindings({ deps, finding }) {
  if (!deps?.machineReviewFindingRepo?.findManyWithFeedbacks || !finding?.jobId) {
    return [];
  }
  try {
    return await deps.machineReviewFindingRepo.findManyWithFeedbacks({
      where: { jobId: finding.jobId },
      orderBy: [{ createdAt: "asc" }],
    });
  } catch (_error) {
    return [];
  }
}

function buildDecisionSummary({ finding, siblingFindings }) {
  const allFindings = Array.isArray(siblingFindings) && siblingFindings.length > 0
    ? siblingFindings
    : (finding ? [finding] : []);
  const findingCount = allFindings.length;

  const listTypes = allFindings
    .map((item) => extractListEvidenceFromFinding(item).listType)
    .filter(Boolean);
  const hasListBlack = listTypes.includes("BLACKLIST");
  const hasListWhite = listTypes.includes("WHITELIST");
  const hasNonListFinding = allFindings.some((item) => {
    const ruleType = String(item?.ruleType || "").trim().toUpperCase();
    return Boolean(ruleType) && ruleType !== "LIST";
  });
  const hitEvidencePresent = allFindings.some((item) => Boolean(asObject(asObject(item?.normalizationJson)?.hit)));
  const primaryListEvidence = extractListEvidenceFromFinding(finding).raw;
  const hasAnyHit = allFindings.some((item) => {
    const ruleType = String(item?.ruleType || "").trim();
    const term = String(item?.term || "").trim();
    const hasHit = Boolean(asObject(asObject(item?.normalizationJson)?.hit));
    return Boolean(ruleType || term || hasHit);
  });

  if (hasListBlack) {
    return {
      decision: "PROHIBIT",
      reason: "LIST_BLACKLIST",
      evidence: {
        listEvidence: primaryListEvidence,
        hitEvidencePresent,
        findingCount,
        hasNonListFinding,
      },
    };
  }
  if (hasListWhite) {
    return {
      decision: "EXEMPT",
      reason: "LIST_WHITELIST",
      evidence: {
        listEvidence: primaryListEvidence,
        hitEvidencePresent,
        findingCount,
        hasNonListFinding,
      },
    };
  }
  const currentRuleType = String(finding?.ruleType || "").trim().toUpperCase();
  if (hasNonListFinding || (currentRuleType && currentRuleType !== "LIST")) {
    return {
      decision: "REVIEW",
      reason: "RULE_HITS",
      evidence: {
        listEvidence: primaryListEvidence,
        hitEvidencePresent,
        findingCount,
        hasNonListFinding,
      },
    };
  }
  if (!hasAnyHit) {
    return {
      decision: "NONE",
      reason: "NO_HITS",
      evidence: {
        listEvidence: primaryListEvidence,
        hitEvidencePresent,
        findingCount,
        hasNonListFinding,
      },
    };
  }

  return {
    decision: "REVIEW",
    reason: "UNKNOWN",
    evidence: {
      listEvidence: primaryListEvidence,
      hitEvidencePresent,
      findingCount,
      hasNonListFinding,
    },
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
  const siblingFindings = await loadSiblingFindings({ deps, finding });
  const decisionSummary = buildDecisionSummary({ finding, siblingFindings });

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
      decisionSummary,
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
