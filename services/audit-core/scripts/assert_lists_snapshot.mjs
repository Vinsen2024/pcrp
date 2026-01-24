import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { createSensitiveListRepo } from "../src/infrastructure/persistence/prisma/sensitiveListRepo.prisma.js";
import { createSensitiveLibraryRepo } from "../src/infrastructure/persistence/prisma/sensitiveLibraryRepo.prisma.js";

const prisma = new PrismaClient();

async function main() {
  const tenantId = 1;
  const stamp = Date.now();
  const listRepo = createSensitiveListRepo(prisma);
  const libraryRepo = createSensitiveLibraryRepo(prisma);

  const createdReleaseIds = [];
  let enabledGroupId = null;
  let disabledGroupId = null;
  let enabledItemId = null;
  let disabledItemId = null;

  try {
    const enabledGroup = await listRepo.createGroup({
      tenantId,
      data: { name: `snapshot-enabled-${stamp}`, listType: "WHITE", enabled: true, createdBy: 1 },
    });
    enabledGroupId = enabledGroup.id;

    const disabledGroup = await listRepo.createGroup({
      tenantId,
      data: { name: `snapshot-disabled-${stamp}`, listType: "WHITE", enabled: false, createdBy: 1 },
    });
    disabledGroupId = disabledGroup.id;

    const enabledItem = await listRepo.createItem({
      tenantId,
      data: {
        groupId: enabledGroup.id,
        matchType: "ISBN",
        matchValue: `ENABLED-${stamp}`,
        reason: "enabled item",
        enabled: true,
      },
    });
    enabledItemId = enabledItem.id;

    const disabledItem = await listRepo.createItem({
      tenantId,
      data: {
        groupId: enabledGroup.id,
        matchType: "ISBN",
        matchValue: `DISABLED-${stamp}`,
        reason: "disabled item",
        enabled: false,
      },
    });
    disabledItemId = disabledItem.id;

    const listsSnapshot = await listRepo.getEnabledListSnapshot(tenantId);
    assert(listsSnapshot.groups.every((group) => group.id !== disabledGroup.id), "disabled group should be excluded");
    assert(listsSnapshot.items.every((item) => item.id !== disabledItem.id), "disabled item should be excluded");

    const draft = await libraryRepo.createDraftRelease();
    const published = await libraryRepo.publishDraftRelease({
      draftId: draft.id,
      publishedById: 1,
      configVersion: `snapshot-${stamp}`,
      snapshot: { terms: [], cooccurrences: [], lists: listsSnapshot },
    });
    createdReleaseIds.push(draft.id);

    const releaseRow = await prisma.sensitiveLibraryRelease.findUnique({ where: { id: published.id } });
    const listsJson = JSON.parse(releaseRow.listsJson || "{}");
    const groupIds = new Set((listsJson.groups || []).map((group) => group.id));
    const itemIds = new Set((listsJson.items || []).map((item) => item.id));

    assert(!groupIds.has(disabledGroup.id), "disabled group persisted into listsJson");
    assert(!itemIds.has(disabledItem.id), "disabled item persisted into listsJson");

    console.log("lists snapshot assertion passed");
  } finally {
    if (createdReleaseIds.length > 0) {
      await prisma.sensitiveLibraryRelease.deleteMany({ where: { id: { in: createdReleaseIds } } });
    }
    if (disabledItemId != null) {
      await prisma.sensitiveListItem.deleteMany({ where: { id: disabledItemId } });
    }
    if (enabledItemId != null) {
      await prisma.sensitiveListItem.deleteMany({ where: { id: enabledItemId } });
    }
    if (disabledGroupId != null) {
      await prisma.sensitiveListGroup.deleteMany({ where: { id: disabledGroupId } });
    }
    if (enabledGroupId != null) {
      await prisma.sensitiveListGroup.deleteMany({ where: { id: enabledGroupId } });
    }
    await prisma.$disconnect();
  }
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exitCode = 1;
});
