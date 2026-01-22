import assert from "node:assert/strict";
import test from "node:test";
import {
  computePatternsSnapshot,
  isSnapshotStale,
  matchTenantPatterns,
} from "../src/services/machineReviewPatterns.js";

test("matchTenantPatterns simple_hit returns finding and context details", () => {
  const groupMap = new Map([[1, ["foo"]]]);
  const tenantPatterns = [
    {
      id: 10,
      name: "simple-hit",
      tag: "tag-a",
      type: "simple_hit",
      score: 2,
      config: { termGroupId: 1 },
      groupMap,
    },
  ];

  const { findings, summary } = matchTenantPatterns({
    segments: [{ source: "TEXT", text: "hello foo world" }],
    tenantPatterns,
  });

  assert.equal(findings.length, 1);
  assert.equal(summary.totalHits, 1);
  const context = JSON.parse(findings[0].context);
  assert.equal(context.patternType, "simple_hit");
  assert.equal(context.termGroupId, 1);
  assert.equal(context.suppressed, false);
});

test("matchTenantPatterns near produces suppressed finding for excludeGroup", () => {
  const groupMap = new Map([
    [1, ["foo"]],
    [2, ["bar"]],
    [3, ["baz"]],
  ]);
  const tenantPatterns = [
    {
      id: 11,
      name: "near-hit",
      tag: "tag-b",
      type: "near",
      score: 3,
      config: {
        anchorGroupId: 1,
        contextGroupId: 2,
        distance: 10,
        excludeGroupId: 3,
        excludeDistance: 6,
        scope: "sentence",
      },
      groupMap,
    },
  ];

  const { findings, summary } = matchTenantPatterns({
    segments: [{ source: "TEXT", text: "foo baz bar" }],
    tenantPatterns,
  });

  assert.equal(findings.length, 1);
  assert.equal(summary.totalHits, 0);
  const context = JSON.parse(findings[0].context);
  assert.equal(context.suppressed, true);
  assert.match(context.suppressedReason, /baz/);
  assert.equal(context.excludeGroupId, 3);
  assert.equal(context.excludeDistance, 6);
});

test("matchTenantPatterns near returns hit when no suppression", () => {
  const groupMap = new Map([
    [1, ["alpha"]],
    [2, ["beta"]],
  ]);
  const tenantPatterns = [
    {
      id: 12,
      name: "near-hit",
      tag: "tag-c",
      type: "near",
      score: 3,
      config: {
        anchorGroupId: 1,
        contextGroupId: 2,
        distance: 10,
        scope: "sentence",
      },
      groupMap,
    },
  ];

  const { findings, summary } = matchTenantPatterns({
    segments: [{ source: "TEXT", text: "alpha beta" }],
    tenantPatterns,
  });

  assert.equal(findings.length, 1);
  assert.equal(summary.totalHits, 1);
  const context = JSON.parse(findings[0].context);
  assert.equal(context.patternType, "near");
  assert.equal(context.distance, 10);
  assert.equal(context.scope, "sentence");
});

test("computePatternsSnapshot uses latest updatedAt", () => {
  const snapshot = computePatternsSnapshot([
    { updatedAt: new Date("2024-01-01T00:00:00Z") },
    { updatedAt: new Date("2024-02-01T00:00:00Z") },
  ]);
  assert.equal(snapshot, "2024-02-01T00:00:00.000Z");
});

test("isSnapshotStale returns true when snapshots differ", () => {
  assert.equal(isSnapshotStale("2024-01-01T00:00:00.000Z", "2024-02-01T00:00:00.000Z"), true);
  assert.equal(isSnapshotStale("2024-01-01T00:00:00.000Z", "2024-01-01T00:00:00.000Z"), false);
});
