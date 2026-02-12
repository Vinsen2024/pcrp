import { buildDraftPayload, canMutateRuleType, normalizeRuleTrack, normalizeRuleType } from "./ruleDraftHelpers.js";
async function validateTagGroupSelector({ deps, tenantId, payloadJson }) {
  if (!payloadJson || typeof payloadJson !== 'object') return null;
  const tagIds = [];
  const groupIds = [];
  if (payloadJson.tag) tagIds.push(String(payloadJson.tag));
  if (Array.isArray(payloadJson.tags)) payloadJson.tags.forEach((id) => tagIds.push(String(id)));
  if (payloadJson.groupId) groupIds.push(String(payloadJson.groupId));
  if (payloadJson.collectionId) groupIds.push(String(payloadJson.collectionId));
  if (tagIds.length === 0 && groupIds.length === 0) return null;

  const [tags, groups] = await Promise.all([
    tagIds.length > 0 ? deps.prisma.sensitiveTag.findMany({ where: { tenantId: Number(tenantId), id: { in: Array.from(new Set(tagIds)) }, status: 'ENABLED' }, select: { id: true } }) : [],
    groupIds.length > 0 ? deps.prisma.sensitiveGroup.findMany({ where: { tenantId: Number(tenantId), id: { in: Array.from(new Set(groupIds)) }, status: 'ENABLED' }, select: { id: true } }) : [],
  ]);
  if (tags.length !== Array.from(new Set(tagIds)).length) return 'invalid selector tag ids';
  if (groups.length !== Array.from(new Set(groupIds)).length) return 'invalid selector group ids';
  return null;
}


function validateCreateBody(body = {}) {
  const name = String(body?.summary || "").trim();
  if (!name) return "rule summary(name) is required";
  const scope = Array.isArray(body?.scope) ? body.scope.filter((item) => typeof item === "string" && item.trim()) : [];
  if (scope.length === 0) return "scope is required";
  return null;
}

export async function createMachineReviewRule({ deps, req }) {
  const tenantId = Number(req?.user?.tenantId || 0);
  if (!tenantId) return { status: 400, error: "tenantId is required" };
  const ruleType = normalizeRuleType(req?.body?.ruleType);
  if (!ruleType || !canMutateRuleType(ruleType)) {
    return { status: 400, error: "only TERM/MATRIX/LIST rules can be created" };
  }

  const ruleTrack = normalizeRuleTrack(req?.body?.ruleTrack) || "ELEMENT_BASED";
  const draftId = typeof req?.body?.ruleId === "string" && req.body.ruleId.trim()
    ? req.body.ruleId.trim()
    : `${ruleType.toLowerCase()}:draft:${Date.now()}`;

  const existing = await deps.machineReviewRuleDraftRepo.findById({ tenantId, id: draftId });
  if (existing) return { status: 409, error: "rule already exists" };

  const validationError = validateCreateBody(req?.body || {});
  if (validationError) return { status: 400, error: validationError };

  const payloadJson = buildDraftPayload({ ruleType, body: req?.body || {} });
  const selectorError = await validateTagGroupSelector({ deps, tenantId, payloadJson });
  if (selectorError) return { status: 400, error: selectorError };
  const draft = await deps.machineReviewRuleDraftRepo.upsert({
    tenantId,
    id: draftId,
    data: {
      ruleType,
      ruleTrack,
      status: "DRAFT",
      payloadJson,
      createdBy: req?.user?.id || null,
      updatedBy: req?.user?.id || null,
    },
  });

  return { item: draft };
}

export default createMachineReviewRule;
