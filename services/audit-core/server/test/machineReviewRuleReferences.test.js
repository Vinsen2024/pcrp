import assert from "node:assert/strict";
import test from "node:test";
import { listElementRuleReferences, listRuleElementReferences } from "../../src/application/use-cases/machineReview/ruleReferences.js";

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
          lists: { groups: [], items: [] },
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

test("listElementRuleReferences returns paged rule relations for element", async () => {
  const deps = createDeps();
  const resp = await listElementRuleReferences({
    deps,
    req: { user: { tenantId: 1, tenantCode: "T1" }, params: { elementId: "TERM:501" }, query: { page: 1, pageSize: 10 } },
  });

  assert.equal(resp.total, 1);
  assert.equal(resp.items[0].ruleId, "matrix:9");
  assert.equal(resp.items[0].relationHint, "ANCHOR");
});

test("listRuleElementReferences returns matrix roles and term primary", async () => {
  const deps = createDeps();
  const matrixResp = await listRuleElementReferences({
    deps,
    req: { user: { tenantId: 1, tenantCode: "T1" }, params: { ruleId: "matrix:9" }, query: {} },
  });
  assert.equal(matrixResp.total, 2);
  assert.deepEqual(matrixResp.items.map((item) => item.role).sort(), ["ANCHOR", "CONTEXT"]);

  const termResp = await listRuleElementReferences({
    deps,
    req: { user: { tenantId: 1, tenantCode: "T1" }, params: { ruleId: "term:101" }, query: {} },
  });
  assert.equal(termResp.total, 1);
  assert.equal(termResp.items[0].role, "PRIMARY");
  assert.equal(termResp.items[0].elementId, "TERM:101");
});
