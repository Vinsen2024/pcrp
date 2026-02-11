import assert from "node:assert/strict";
import test from "node:test";
import { queryMachineReviewFindingsAudit } from "../../src/application/use-cases/machineReview/queryMachineReviewFindingsAudit.js";

function createBaseFinding(overrides = {}) {
  return {
    id: 1,
    jobId: 11,
    taskId: 22,
    ruleId: "term:foo",
    ruleType: "TERM",
    term: "foo",
    context: null,
    normalizationJson: {
      hit: {
        ruleEvidence: {
          ruleId: "term:foo",
          ruleType: "TERM",
          ruleTrack: "ELEMENT_BASED",
          relation: "NONE",
        },
        locator: {
          span: { start: 1, end: 3 },
          sourceScope: "PARAGRAPH",
          locatorLevel: "SPAN",
          snippet: "foo",
        },
      },
    },
    rulesetHash: "h1",
    job: { id: 11, effectiveAt: new Date("2026-02-01T00:00:00.000Z"), rulesetHash: "h1" },
    ...overrides,
  };
}

test("queryMachineReviewFindingsAudit applies rulesetHash filter at repo level and returns minimal audit fields", async () => {
  let capturedWhere = null;
  const deps = {
    machineReviewFindingRepo: {
      async findManyForAudit({ where }) {
        capturedWhere = where;
        return [createBaseFinding({ id: 99, rulesetHash: "hash-abc", job: { id: 11, effectiveAt: new Date("2026-02-02T00:00:00.000Z"), rulesetHash: "hash-abc" } })];
      },
    },
  };

  const result = await queryMachineReviewFindingsAudit({
    deps,
    params: { rulesetHash: "hash-abc" },
  });

  assert.equal(capturedWhere.rulesetHash, "hash-abc");
  assert.equal(capturedWhere.job.rulesetHash, "hash-abc");
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].rulesetHash, "hash-abc");
  assert.equal(result.items[0].decisionSummary.decision, "REVIEW");
  assert.equal(result.items[0].locator.locatorLevel, "SPAN");
});

test("queryMachineReviewFindingsAudit supports LIST BLACKLIST/WHITELIST filtering", async () => {
  const deps = {
    machineReviewFindingRepo: {
      async findManyForAudit() {
        return [
          createBaseFinding({
            id: 1,
            ruleId: "list:1:1",
            ruleType: "LIST",
            term: "9780000000001",
            normalizationJson: {
              hit: {
                ruleEvidence: {
                  ruleId: "list:1:1",
                  ruleType: "LIST",
                  ruleTrack: "AUTHORITATIVE_METADATA",
                  listType: "BLACKLIST",
                  decisionSemantic: "DENY",
                  matchKey: "9780000000001",
                },
              },
            },
          }),
          createBaseFinding({
            id: 2,
            ruleId: "list:2:2",
            ruleType: "LIST",
            term: "9780000000002",
            normalizationJson: {
              hit: {
                ruleEvidence: {
                  ruleId: "list:2:2",
                  ruleType: "LIST",
                  ruleTrack: "AUTHORITATIVE_METADATA",
                  listType: "WHITELIST",
                  decisionSemantic: "EXEMPT",
                  matchKey: "9780000000002",
                },
              },
            },
          }),
        ];
      },
    },
  };

  const blacklist = await queryMachineReviewFindingsAudit({ deps, params: { ruleType: "LIST", listType: "BLACKLIST" } });
  assert.equal(blacklist.items.length, 1);
  assert.equal(blacklist.items[0].findingId, 1);
  assert.equal(blacklist.items[0].decision, "PROHIBIT");

  const whitelist = await queryMachineReviewFindingsAudit({ deps, params: { ruleType: "LIST", listType: "WHITELIST" } });
  assert.equal(whitelist.items.length, 1);
  assert.equal(whitelist.items[0].findingId, 2);
  assert.equal(whitelist.items[0].decision, "EXEMPT");
});

test("queryMachineReviewFindingsAudit returns MATRIX ruleEvidence for ELEMENT_BASED track", async () => {
  const deps = {
    machineReviewFindingRepo: {
      async findManyForAudit() {
        return [
          createBaseFinding({
            id: 7,
            ruleId: "matrix:g-1",
            ruleType: "MATRIX",
            normalizationJson: {
              hit: {
                ruleEvidence: {
                  ruleId: "matrix:g-1",
                  ruleType: "MATRIX",
                  ruleTrack: "ELEMENT_BASED",
                  elements: { anchors: ["危险词"], contexts: ["步骤"] },
                  relation: "CO_OCCURRENCE",
                  conditions: { slop: 30, order: "ANY", window: "WINDOW" },
                },
                locator: {
                  span: { start: 5, end: 11 },
                  sourceScope: "WINDOW",
                  locatorLevel: "SPAN",
                  snippet: "示例危险词上下文",
                },
              },
            },
          }),
        ];
      },
    },
  };

  const result = await queryMachineReviewFindingsAudit({ deps, params: { ruleTrack: "ELEMENT_BASED", ruleType: "MATRIX" } });
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].ruleEvidence.ruleTrack, "ELEMENT_BASED");
  assert.equal(result.items[0].ruleEvidence.relation, "CO_OCCURRENCE");
  assert.deepEqual(result.items[0].ruleEvidence.elements, {
    anchors: [{ elementId: null, canonical: "危险词" }],
    contexts: [{ elementId: null, canonical: "步骤" }],
  });
});

test("queryMachineReviewFindingsAudit adapts legacy string[] elements into elementRef[]", async () => {
  const deps = {
    machineReviewFindingRepo: {
      async findManyForAudit() {
        return [
          createBaseFinding({
            id: 51,
            ruleId: "term:legacy",
            ruleType: "TERM",
            normalizationJson: {
              hit: {
                ruleEvidence: {
                  ruleId: "term:legacy",
                  ruleType: "TERM",
                  ruleTrack: "ELEMENT_BASED",
                  elements: ["旧词"],
                  relation: "NONE",
                },
              },
            },
          }),
        ];
      },
    },
  };

  const result = await queryMachineReviewFindingsAudit({ deps, params: { ruleType: "TERM" } });
  assert.equal(result.items.length, 1);
  assert.deepEqual(result.items[0].ruleEvidence.elements, [{ elementId: null, canonical: "旧词" }]);
});

test("queryMachineReviewFindingsAudit handles historical findings without hit gracefully", async () => {
  const deps = {
    machineReviewFindingRepo: {
      async findManyForAudit() {
        return [
          createBaseFinding({
            id: 31,
            ruleId: "term:legacy",
            ruleType: "TERM",
            term: "legacy",
            normalizationJson: null,
          }),
          createBaseFinding({
            id: 32,
            ruleId: null,
            ruleType: null,
            term: "",
            normalizationJson: null,
            context: null,
          }),
        ];
      },
    },
  };

  const result = await queryMachineReviewFindingsAudit({ deps, params: {} });
  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].ruleEvidence.ruleTrack, "ELEMENT_BASED");
  assert.equal(result.items[0].locator, null);
  assert.equal(result.items[1].ruleEvidence, null);
  assert.equal(result.items[1].decisionSummary.decision, "NONE");
});
