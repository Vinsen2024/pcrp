import { buildDraftPayload, ensureMutableDraftStatus } from "./ruleDraftHelpers.js";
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


export async function updateMachineReviewRule({ deps, req }) {
  const tenantId = Number(req?.user?.tenantId || 0);
  if (!tenantId) return { status: 400, error: "tenantId is required" };
  const ruleId = String(req?.params?.ruleId || "").trim();
  if (!ruleId) return { status: 400, error: "ruleId is required" };

  const existing = await deps.machineReviewRuleDraftRepo.findById({ tenantId, id: ruleId });
  if (!existing) return { status: 404, error: "rule draft not found" };
  if (!ensureMutableDraftStatus(existing.status)) {
    return { status: 409, error: "only DRAFT/READY rules can be edited" };
  }

  const payloadJson = buildDraftPayload({ ruleType: existing.ruleType, body: req?.body || {} });
  const selectorError = await validateTagGroupSelector({ deps, tenantId, payloadJson });
  if (selectorError) return { status: 400, error: selectorError };
  const updated = await deps.machineReviewRuleDraftRepo.update({
    tenantId,
    id: ruleId,
    data: {
      payloadJson,
      status: req?.body?.status && ensureMutableDraftStatus(req.body.status) ? req.body.status : existing.status,
      updatedBy: req?.user?.id || null,
    },
  });

  return { item: updated };
}

export default updateMachineReviewRule;
