import assert from "node:assert/strict";
import test from "node:test";
import { importMachineReviewListItems } from "../../src/application/use-cases/machineReview/importMachineReviewListItems.js";
import { validateMachineReviewListPublish } from "../../src/application/use-cases/machineReview/validateMachineReviewListPublish.js";
import { detectListByIsbn } from "../../src/domain/machineReview/detectors/detectListByIsbn.js";

function baseDeps({ groupListType = "BLACK", draftEntries = [], publishedReleases = [], existingItems = [] } = {}) {
  const writes = [];
  return {
    writes,
    deps: {
      sensitiveListRepo: {
        async findGroupById() {
          return { id: 10, listType: groupListType, name: "G" };
        },
        async listAllItemsForConflictCheck() {
          return draftEntries;
        },
        async listItems() {
          return { items: existingItems };
        },
        async createManyItems({ items }) {
          writes.push(...items);
          return { count: items.length };
        },
      },
      sensitiveLibraryRepo: {
        async listPublishedReleases() {
          return publishedReleases;
        },
      },
    },
  };
}

test("import: BLACKLIST conflicts with existing WHITELIST ISBN and is rejected from write", async () => {
  const { deps, writes } = baseDeps({
    groupListType: "BLACK",
    draftEntries: [{ listId: 2, listType: "WHITE", matchKey: "9780000000001" }],
    existingItems: [],
  });

  const result = await importMachineReviewListItems({
    deps,
    tenantId: 1,
    listId: 10,
    matchValuesText: "9780000000001\n9780000000002",
    reason: null,
    enabled: true,
  });

  assert.equal(result.conflictCount, 1);
  assert.equal(result.importedCount, 1);
  assert.equal(writes.some((item) => item.matchValue === "9780000000001"), false);
  assert.equal(writes.some((item) => item.matchValue === "9780000000002"), true);
});

test("import: WHITELIST conflicts with existing BLACKLIST ISBN and is rejected from write", async () => {
  const { deps, writes } = baseDeps({
    groupListType: "WHITE",
    draftEntries: [{ listId: 3, listType: "BLACK", matchKey: "9780000000009" }],
    existingItems: [],
  });

  const result = await importMachineReviewListItems({
    deps,
    tenantId: 1,
    listId: 10,
    matchValuesText: "9780000000009",
    reason: null,
    enabled: true,
  });

  assert.equal(result.conflictCount, 1);
  assert.equal(result.importedCount, 0);
  assert.equal(writes.length, 0);
});

test("publish validation fails when draft has BLACK/WHITE conflicts", async () => {
  const { deps } = baseDeps({
    groupListType: "BLACK",
    draftEntries: [{ listId: 2, listType: "WHITE", matchKey: "9780000000011" }],
    existingItems: [{ matchValue: "9780000000011" }],
  });

  const result = await validateMachineReviewListPublish({ deps, tenantId: 1, listId: 10 });
  assert.equal(result.ok, false);
  assert.equal(result.conflictCount > 0, true);
});

test("detectListByIsbn unchanged in non-conflict snapshot", () => {
  const snapshot = {
    groups: [{ id: 1, listType: "WHITE", enabled: true, groupName: "白名单" }],
    items: [{ id: 1, groupId: 1, matchType: "ISBN", matchValue: "9780000000002", enabled: true }],
  };
  const hit = detectListByIsbn("9780000000002", snapshot);
  assert.equal(hit?.listType, "WHITE");
});
