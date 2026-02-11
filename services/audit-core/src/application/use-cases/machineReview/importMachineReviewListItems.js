import { buildImportPlan } from "./listMutualExclusion.js";

const MATCH_TYPE = "ISBN";

function parseIsbnLines(text) {
  const raw = typeof text === "string" ? text : "";
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return Array.from(new Set(lines));
}

function normalizeListType(value) {
  const raw = String(value || "").trim().toUpperCase();
  if (raw === "BLACK") return "BLACKLIST";
  if (raw === "WHITE") return "WHITELIST";
  if (raw === "BLACKLIST" || raw === "WHITELIST") return raw;
  return null;
}

function collectPublishedEntries(releases) {
  const rows = [];
  (Array.isArray(releases) ? releases : []).forEach((release) => {
    const groups = Array.isArray(release?.lists?.groups) ? release.lists.groups : [];
    const items = Array.isArray(release?.lists?.items) ? release.lists.items : [];
    const groupIndex = new Map(groups.map((group) => [Number(group.id), group]));
    items.forEach((item) => {
      const group = groupIndex.get(Number(item?.groupId));
      if (!group) return;
      rows.push({
        listId: group.id,
        listType: group.listType,
        matchKey: item?.matchValue,
      });
    });
  });
  return rows;
}

export async function importMachineReviewListItems({ deps, tenantId, listId, matchValuesText, reason, enabled = true }) {
  const group = await deps.sensitiveListRepo.findGroupById({ tenantId, id: listId });
  if (!group) {
    const error = new Error("group not found");
    error.status = 404;
    throw error;
  }

  const inputMatchKeys = parseIsbnLines(matchValuesText);
  if (inputMatchKeys.length === 0) {
    const error = new Error("matchValuesText is required");
    error.status = 400;
    throw error;
  }

  const [draftEntries, publishedReleases, existingInGroup] = await Promise.all([
    deps.sensitiveListRepo.listAllItemsForConflictCheck({ tenantId }),
    deps.sensitiveLibraryRepo.listPublishedReleases({ tenantId }),
    deps.sensitiveListRepo.listItems({ tenantId, page: 1, pageSize: 100000, groupId: listId }),
  ]);

  const existingDraftSameListMatchKeys = (existingInGroup?.items || []).map((item) => item.matchValue);
  const publishedEntries = collectPublishedEntries(publishedReleases);
  const plan = buildImportPlan({
    targetListId: group.id,
    targetListType: normalizeListType(group.listType),
    inputMatchKeys,
    existingDraftSameListMatchKeys,
    draftEntries,
    publishedEntries,
  });

  if (plan.accepted.length > 0) {
    await deps.sensitiveListRepo.createManyItems({
      tenantId,
      items: plan.accepted.map((matchValue) => ({
        groupId: group.id,
        matchType: MATCH_TYPE,
        matchValue,
        reason,
        enabled,
      })),
    });
  }

  return {
    importedCount: plan.importedCount,
    skippedDuplicatesCount: plan.skippedDuplicatesCount,
    invalidCount: plan.invalidCount,
    conflictCount: plan.conflictCount,
    conflictSamples: plan.conflictSamples,
  };
}

export default importMachineReviewListItems;
