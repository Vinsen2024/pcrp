import { findCrossListConflicts } from "./listMutualExclusion.js";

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

export async function validateMachineReviewListPublish({ deps, tenantId, listId }) {
  const group = await deps.sensitiveListRepo.findGroupById({ tenantId, id: listId });
  if (!group) {
    const error = new Error("group not found");
    error.status = 404;
    throw error;
  }

  const [itemsResp, draftEntries, publishedReleases] = await Promise.all([
    deps.sensitiveListRepo.listItems({ tenantId, page: 1, pageSize: 100000, groupId: listId }),
    deps.sensitiveListRepo.listAllItemsForConflictCheck({ tenantId }),
    deps.sensitiveLibraryRepo.listPublishedReleases({ tenantId }),
  ]);

  const candidateMatchKeys = (itemsResp?.items || []).map((item) => item.matchValue);
  const publishedEntries = collectPublishedEntries(publishedReleases);

  const { conflictSamples } = findCrossListConflicts({
    targetListId: group.id,
    targetListType: normalizeListType(group.listType),
    candidateMatchKeys,
    draftEntries,
    publishedEntries,
  });

  return {
    ok: conflictSamples.length === 0,
    conflictCount: conflictSamples.length,
    conflictSamples,
  };
}

export default validateMachineReviewListPublish;
