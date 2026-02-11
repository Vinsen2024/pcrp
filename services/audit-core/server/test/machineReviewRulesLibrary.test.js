import assert from "node:assert/strict";
import test from "node:test";
import { listMachineReviewRules } from "../../src/application/use-cases/machineReview/listMachineReviewRules.js";
import { getMachineReviewRuleDetail } from "../../src/application/use-cases/machineReview/getMachineReviewRuleDetail.js";

function createDeps() {
  return {
    sensitiveLibraryRepo: {
      async findActivePublishedRelease() {
        return {
          configVersion: "v-rules-1",
          publishedAt: new Date("2026-02-11T00:00:00.000Z"),
          terms: [{ id: 101, term: "炸药", enabled: true }],
          cooccurrences: [],
          entities: [{ id: 301, type: "PUBLISHER", name: "人民出版社", aliases: [], enabled: true }],
          themes: [{ id: 401, code: "T-A", name: "危险主题", enabled: true }],
          lists: {
            groups: [
              { id: 1, groupName: "黑名单", listType: "BLACK", enabled: true },
              { id: 2, groupName: "白名单", listType: "WHITE", enabled: true },
            ],
            items: [
              { id: 11, groupId: 1, matchType: "ISBN", matchValue: "9780000000001", enabled: true },
              { id: 22, groupId: 2, matchType: "ISBN", matchValue: "9780000000002", enabled: true },
            ],
          },
        };
      },
    },
    userMatrixRepo: {
      async listEnabledUserGroups() {
        return [
          {
            id: 9,
            name: "危险组合",
            enabled: true,
            rule: { enabled: true, slop: 30 },
            anchors: [{ id: 501, term: "危险词" }],
            contexts: [{ id: 502, term: "步骤" }],
          },
        ];
      },
    },
    platformMatrixRepo: {
      async findAssignmentWithPublish() { return null; },
      async findActivePublish() { return null; },
      async listEnabledGroupsWithAnchorsContextsRules() { return []; },
    },
  };
}

test("listMachineReviewRules supports filters: ruleTrack/ruleType/listType/q", async () => {
  const deps = createDeps();
  const baseReq = { user: { tenantId: 1, tenantCode: "T1" }, query: {} };

  const all = await listMachineReviewRules({ deps, req: baseReq });
  assert.equal(all.items.some((item) => item.ruleType === "MATRIX"), true);
  assert.equal(all.items.some((item) => item.ruleType === "LIST"), true);

  const matrix = await listMachineReviewRules({ deps, req: { ...baseReq, query: { ruleType: "MATRIX", ruleTrack: "ELEMENT_BASED" } } });
  assert.equal(matrix.items.length, 1);
  assert.equal(matrix.items[0].ruleType, "MATRIX");

  const black = await listMachineReviewRules({ deps, req: { ...baseReq, query: { ruleType: "LIST", listType: "BLACKLIST" } } });
  assert.equal(black.items.length, 1);
  assert.equal(black.items[0].ruleEvidence.listType, "BLACKLIST");

  const search = await listMachineReviewRules({ deps, req: { ...baseReq, query: { q: "theme" } } });
  assert.equal(search.items.length, 1);
  assert.equal(search.items[0].ruleType, "THEME");
});

test("listMachineReviewRules MATRIX ruleEvidence contains elements/relation/conditions", async () => {
  const deps = createDeps();
  const resp = await listMachineReviewRules({ deps, req: { user: { tenantId: 1, tenantCode: "T1" }, query: { ruleType: "MATRIX" } } });
  assert.equal(resp.items.length, 1);
  const matrix = resp.items[0];
  assert.equal(matrix.ruleEvidence.relation, "CO_OCCURRENCE");
  assert.deepEqual(matrix.ruleEvidence.elements.anchors, [{ elementId: "TERM:501", canonical: "危险词" }]);
  assert.deepEqual(matrix.ruleEvidence.elements.contexts, [{ elementId: "TERM:502", canonical: "步骤" }]);
  assert.equal(typeof matrix.ruleEvidence.conditions, "object");
});

test("listMachineReviewRules LIST ruleEvidence contains listId/listType/decisionSemantic/matchKey/source", async () => {
  const deps = createDeps();
  const resp = await listMachineReviewRules({ deps, req: { user: { tenantId: 1, tenantCode: "T1" }, query: { ruleType: "LIST", listType: "WHITELIST" } } });
  assert.equal(resp.items.length, 1);
  const list = resp.items[0];
  assert.equal(list.ruleTrack, "AUTHORITATIVE_METADATA");
  assert.equal(list.ruleEvidence.listId, 2);
  assert.equal(list.ruleEvidence.listType, "WHITELIST");
  assert.equal(list.ruleEvidence.decisionSemantic, "EXEMPT");
  assert.equal(list.ruleEvidence.matchKey, "9780000000002");
  assert.equal(list.ruleEvidence.source, "METADATA");
});

test("getMachineReviewRuleDetail returns specific rule and handles not-found", async () => {
  const deps = createDeps();
  const found = await getMachineReviewRuleDetail({ deps, req: { user: { tenantId: 1, tenantCode: "T1" }, params: { ruleId: "matrix:9" } } });
  assert.equal(found.item.ruleType, "MATRIX");

  const missing = await getMachineReviewRuleDetail({ deps, req: { user: { tenantId: 1, tenantCode: "T1" }, params: { ruleId: "not-exists" } } });
  assert.equal(missing.status, 404);
});
