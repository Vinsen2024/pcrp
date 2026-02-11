import test from "node:test";
import assert from "node:assert/strict";
import { computeExecutionRulesetHash, computeRulesetHash } from "../../src/domain/machineReview/rulesetHash.js";
import { computeManagementRulesetHash } from "../../src/application/use-cases/machineReview/ruleDraftHelpers.js";

test("rulesetHash stays stable when object/array order changes", () => {
  const left = computeRulesetHash({
    sensitiveSnapshot: {
      configVersion: "v1",
      terms: [{ term: "A", level: "HIGH" }, { term: "B", level: "LOW" }],
      cooccurrences: [{ anchor: "X", companions: ["Y", "Z"], slop: 2 }],
      lists: { groups: [{ id: 2 }, { id: 1 }], items: [{ id: 9, groupId: 1 }, { id: 8, groupId: 2 }] },
      entities: [{ id: 10, name: "Foo" }],
      themes: [{ id: 30, code: "T1" }],
    },
    matrixRules: {
      scope: "platform",
      version: "platform-1",
      groups: [{ id: 2, name: "g2" }, { id: 1, name: "g1" }],
    },
  });

  const right = computeRulesetHash({
    sensitiveSnapshot: {
      themes: [{ code: "T1", id: 30 }],
      entities: [{ name: "Foo", id: 10 }],
      cooccurrences: [{ companions: ["Z", "Y"], slop: 2, anchor: "X" }],
      lists: { items: [{ groupId: 2, id: 8 }, { groupId: 1, id: 9 }], groups: [{ id: 1 }, { id: 2 }] },
      terms: [{ level: "LOW", term: "B" }, { level: "HIGH", term: "A" }],
      configVersion: "v1",
    },
    matrixRules: {
      groups: [{ name: "g1", id: 1 }, { name: "g2", id: 2 }],
      version: "platform-1",
      scope: "platform",
    },
  });

  assert.equal(left, right);
});

test("rulesetHash changes when rules change", () => {
  const base = computeRulesetHash({
    sensitiveSnapshot: {
      configVersion: "v1",
      terms: [{ term: "A" }],
      cooccurrences: [],
      lists: { groups: [], items: [] },
      entities: [],
      themes: [],
    },
    matrixRules: null,
  });

  const changed = computeRulesetHash({
    sensitiveSnapshot: {
      configVersion: "v1",
      terms: [{ term: "A" }, { term: "B" }],
      cooccurrences: [],
      lists: { groups: [], items: [] },
      entities: [],
      themes: [],
    },
    matrixRules: null,
  });

  assert.notEqual(base, changed);
});

test("computeExecutionRulesetHash alias stays consistent with computeRulesetHash", () => {
  const payload = {
    sensitiveSnapshot: {
      configVersion: "v1",
      terms: [{ term: "A" }],
      cooccurrences: [],
      lists: { groups: [], items: [] },
      entities: [],
      themes: [],
    },
    matrixRules: null,
  };
  assert.equal(computeExecutionRulesetHash(payload), computeRulesetHash(payload));
});

test("management ruleset hash changes when drafts payload changes", () => {
  const baseExecutionRulesetHash = "abc";
  const left = computeManagementRulesetHash({
    baseExecutionRulesetHash,
    tenantId: 1,
    drafts: [{ id: "term:1", ruleType: "TERM", ruleTrack: "ELEMENT_BASED", status: "READY", payloadJson: { canonical: "A" } }],
  });
  const right = computeManagementRulesetHash({
    baseExecutionRulesetHash,
    tenantId: 1,
    drafts: [{ id: "term:1", ruleType: "TERM", ruleTrack: "ELEMENT_BASED", status: "READY", payloadJson: { canonical: "A-CHANGED" } }],
  });
  assert.notEqual(left, right);
});
