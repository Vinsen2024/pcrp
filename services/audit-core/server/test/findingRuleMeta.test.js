import test from "node:test";
import assert from "node:assert/strict";
import { deriveRuleMetaFromHit } from "../../src/domain/machineReview/findingRuleMeta.js";

test("matrix hit uses matrix namespace ruleId", () => {
  const hit = { type: "COMPOSITE", explain: { ruleId: "group-7", ruleType: "MATRIX" } };
  const got = deriveRuleMetaFromHit(hit);
  assert.equal(got.ruleType, "MATRIX");
  assert.equal(got.ruleId, "matrix:group-7");
});

test("term hit uses term namespace ruleId", () => {
  const hit = { type: "SINGLE", termMain: "敏感词" };
  const got = deriveRuleMetaFromHit(hit);
  assert.equal(got.ruleType, "TERM");
  assert.equal(got.ruleId, "term:敏感词");
});

test("list hit builds combined group+item ruleId", () => {
  const hit = {
    type: "LIST_SIGNAL",
    explain: {
      ruleType: "LIST",
      matchedGroups: [{ groupId: 12, itemId: 56 }],
    },
  };
  const got = deriveRuleMetaFromHit(hit);
  assert.equal(got.ruleType, "LIST");
  assert.equal(got.ruleId, "list:12:56");
});
