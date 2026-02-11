import assert from "node:assert/strict";
import test from "node:test";
import { listMachineReviewRules } from "../../src/application/use-cases/machineReview/listMachineReviewRules.js";
import { createMachineReviewRule } from "../../src/application/use-cases/machineReview/createMachineReviewRule.js";
import { updateMachineReviewRule } from "../../src/application/use-cases/machineReview/updateMachineReviewRule.js";
import { markMachineReviewRuleReady } from "../../src/application/use-cases/machineReview/markMachineReviewRuleReady.js";
import { publishMachineReviewRuleFast } from "../../src/application/use-cases/machineReview/publishMachineReviewRuleFast.js";
import { disableMachineReviewRule } from "../../src/application/use-cases/machineReview/disableMachineReviewRule.js";
import { publishMachineReviewRuleset } from "../../src/application/use-cases/machineReview/publishMachineReviewRuleset.js";

function createDraftRepoMock() {
  const store = new Map();
  return {
    async listByTenant({ tenantId }) {
      return Array.from(store.values()).filter((item) => item.tenantId === Number(tenantId));
    },
    async findById({ tenantId, id }) {
      return store.get(`${tenantId}:${id}`) || null;
    },
    async upsert({ tenantId, id, data }) {
      const key = `${tenantId}:${id}`;
      const next = {
        tenantId: Number(tenantId),
        id,
        ruleType: data.ruleType,
        ruleTrack: data.ruleTrack,
        status: data.status || "DRAFT",
        payloadJson: data.payloadJson || null,
        createdAt: new Date(),
        updatedAt: new Date(),
        lastPublishedAt: data.lastPublishedAt || null,
      };
      store.set(key, next);
      return next;
    },
    async update({ tenantId, id, data }) {
      const key = `${tenantId}:${id}`;
      const existing = store.get(key);
      if (!existing) return null;
      const next = { ...existing, ...data, updatedAt: new Date() };
      store.set(key, next);
      return next;
    },
    async markPublished({ tenantId, ids, publishedAt, rulesetHash }) {
      ids.forEach((id) => {
        const key = `${tenantId}:${id}`;
        const existing = store.get(key);
        if (!existing) return;
        store.set(key, { ...existing, status: "ACTIVE", lastPublishedAt: publishedAt, publishedRulesetHash: rulesetHash });
      });
      return { count: ids.length };
    },
  };
}

function createDeps() {
  return {
    sensitiveLibraryRepo: {
      async findActivePublishedRelease() {
        return {
          configVersion: "v-rules-1",
          publishedAt: new Date("2026-02-11T00:00:00.000Z"),
          terms: [{ id: 101, term: "炸药", enabled: true }],
          cooccurrences: [],
          entities: [],
          themes: [],
          lists: { groups: [], items: [] },
        };
      },
    },
    userMatrixRepo: {
      async listEnabledUserGroups() {
        return [{ id: 9, name: "危险组合", enabled: true, rule: { enabled: true, slop: 30 }, anchors: [{ id: 501, term: "危险词" }], contexts: [{ id: 502, term: "步骤" }] }];
      },
    },
    platformMatrixRepo: {
      async findAssignmentWithPublish() { return null; },
      async findActivePublish() { return null; },
      async listEnabledGroupsWithAnchorsContextsRules() { return []; },
    },
    machineReviewRuleDraftRepo: createDraftRepoMock(),
  };
}

test("create/edit draft does not mutate active ruleset hash", async () => {
  const deps = createDeps();
  const reqBase = { user: { tenantId: 1, tenantCode: "T1", id: 1 }, query: {} };

  const before = await listMachineReviewRules({ deps, req: reqBase });
  const activeHashBefore = before.items.find((item) => item.ruleId === "term:101")?.rulesetHash;

  const created = await createMachineReviewRule({ deps, req: { ...reqBase, body: { ruleId: "term:101", ruleType: "TERM", canonical: "炸药（草稿）" } } });
  assert.equal(created.item.status, "DRAFT");

  const edited = await updateMachineReviewRule({ deps, req: { ...reqBase, params: { ruleId: "term:101" }, body: { canonical: "炸药（草稿v2）" } } });
  assert.equal(edited.item.status, "DRAFT");

  const after = await listMachineReviewRules({ deps, req: reqBase });
  const activeHashAfter = after.items.find((item) => item.ruleId === "term:101")?.rulesetHash;
  assert.equal(activeHashAfter, activeHashBefore);

  const term = after.items.find((item) => item.ruleId === "term:101");
  assert.equal(term.ruleStatus, "DRAFT");
  assert.equal(term.hasUnpublishedChanges, true);
  assert.equal(term.isInActiveRuleset, true);
});

test("ready + publish-fast generates ruleset hash and transitions to ACTIVE", async () => {
  const deps = createDeps();
  const reqBase = { user: { tenantId: 1, tenantCode: "T1", id: 1 }, query: {} };

  await createMachineReviewRule({ deps, req: { ...reqBase, body: { ruleId: "matrix:new-1", ruleType: "MATRIX", anchors: [{ canonical: "a" }], contexts: [{ canonical: "b" }] } } });
  await markMachineReviewRuleReady({ deps, req: { ...reqBase, params: { ruleId: "matrix:new-1" } } });

  const fast = await publishMachineReviewRuleFast({ deps, req: { ...reqBase, params: { ruleId: "matrix:new-1" }, body: {} } });
  assert.equal(typeof fast.rulesetHash, "string");
  assert.equal(Boolean(fast.effectiveAt), true);

  const listed = await listMachineReviewRules({ deps, req: reqBase });
  const matrix = listed.items.find((item) => item.ruleId === "matrix:new-1");
  assert.equal(matrix.ruleStatus, "ACTIVE");
});

test("disabled rule remains in active set before publish marker and shows unpublished changes", async () => {
  const deps = createDeps();
  const reqBase = { user: { tenantId: 1, tenantCode: "T1", id: 1 }, query: {} };

  await createMachineReviewRule({ deps, req: { ...reqBase, body: { ruleId: "term:101", ruleType: "TERM", canonical: "炸药" } } });
  await disableMachineReviewRule({ deps, req: { ...reqBase, params: { ruleId: "term:101" } } });

  const listed = await listMachineReviewRules({ deps, req: reqBase });
  const term = listed.items.find((item) => item.ruleId === "term:101");
  assert.equal(term.ruleStatus, "DISABLED");
  assert.equal(term.isInActiveRuleset, true);
  assert.equal(term.hasUnpublishedChanges, true);
});

test("publishMachineReviewRuleset returns MANAGEMENT_ONLY when drafts publish but execution hash unchanged", async () => {
  const deps = createDeps();
  const reqBase = { user: { tenantId: 1, tenantCode: "T1", id: 1 }, query: {}, body: {} };

  await createMachineReviewRule({ deps, req: { ...reqBase, body: { ruleId: "term:new-1", ruleType: "TERM", canonical: "新增词" } } });
  await markMachineReviewRuleReady({ deps, req: { ...reqBase, params: { ruleId: "term:new-1" } } });

  const result = await publishMachineReviewRuleset({ deps, req: reqBase });
  assert.equal(typeof result.managementRulesetHash, "string");
  assert.equal(typeof result.executionRulesetHash, "string");
  assert.equal(result.publishEffect, "MANAGEMENT_ONLY");
});

test("publishMachineReviewRuleset returns EXECUTION_CHANGED when execution hash changes during publish", async () => {
  const state = { version: 1 };
  const deps = {
    sensitiveLibraryRepo: {
      async findActivePublishedRelease() {
        return {
          configVersion: `v-rules-${state.version}`,
          publishedAt: new Date("2026-02-11T00:00:00.000Z"),
          terms: [{ id: 101, term: `炸药-${state.version}`, enabled: true }],
          cooccurrences: [],
          entities: [],
          themes: [],
          lists: { groups: [], items: [] },
        };
      },
    },
    userMatrixRepo: {
      async listEnabledUserGroups() {
        return [];
      },
    },
    platformMatrixRepo: {
      async findAssignmentWithPublish() { return null; },
      async findActivePublish() { return null; },
      async listEnabledGroupsWithAnchorsContextsRules() { return []; },
    },
    machineReviewRuleDraftRepo: {
      async listByTenant() {
        return [{ tenantId: 1, id: "term:101", ruleType: "TERM", ruleTrack: "ELEMENT_BASED", status: "READY", payloadJson: { canonical: "炸药" } }];
      },
      async markPublished() {
        state.version = 2;
        return { count: 1 };
      },
    },
  };

  const result = await publishMachineReviewRuleset({ deps, req: { user: { tenantId: 1, tenantCode: "T1" }, body: {} } });
  assert.equal(typeof result.managementRulesetHash, "string");
  assert.equal(typeof result.executionRulesetHash, "string");
  assert.equal(result.publishEffect, "EXECUTION_CHANGED");
});
