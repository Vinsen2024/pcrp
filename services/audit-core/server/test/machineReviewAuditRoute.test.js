import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import machineReviewRouter from "../../src/entrypoints/http/routes/machineReview.js";

function createFinding(overrides = {}) {
  return {
    id: 1,
    jobId: 11,
    taskId: 22,
    ruleId: "term:foo",
    ruleType: "TERM",
    term: "foo",
    context: null,
    createdAt: new Date("2026-02-03T00:00:00.000Z"),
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

async function withServer(deps, fn) {
  const app = express();
  app.use((req, _res, next) => {
    req.deps = deps;
    req.user = { id: 1, tenantId: 1, tenantCode: "T1", role: "TENANT_ADMIN" };
    next();
  });
  app.use("/api/machine-review", machineReviewRouter);
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });
  const { port } = server.address();
  try {
    await fn({ port });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("GET /api/machine-review/findings/audit happy path returns pageInfo", async () => {
  const deps = {
    machineReviewFindingRepo: {
      async findManyForAudit() {
        return [createFinding({ id: 1 }), createFinding({ id: 2, ruleId: "term:bar", term: "bar" })];
      },
    },
  };

  await withServer(deps, async ({ port }) => {
    const res = await fetch(`http://127.0.0.1:${port}/api/machine-review/findings/audit`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(Array.isArray(body.items), true);
    assert.equal(body.items.length, 2);
    assert.deepEqual(body.pageInfo, { page: 1, pageSize: 20, total: 2 });
    assert.equal(body.items[0].locatorSummary.locatorLevel, "SPAN");
  });
});

test("GET /api/machine-review/findings/audit applies rulesetHash and effectiveAt range", async () => {
  let capturedWhere = null;
  const deps = {
    machineReviewFindingRepo: {
      async findManyForAudit({ where }) {
        capturedWhere = where;
        return [createFinding({ id: 9, rulesetHash: "hash-abc", job: { id: 11, effectiveAt: new Date("2026-02-04T00:00:00.000Z"), rulesetHash: "hash-abc" } })];
      },
    },
  };

  await withServer(deps, async ({ port }) => {
    const query = new URLSearchParams({
      rulesetHash: "hash-abc",
      effectiveAtStart: "2026-02-01T00:00:00.000Z",
      effectiveAtEnd: "2026-02-08T00:00:00.000Z",
    });
    const res = await fetch(`http://127.0.0.1:${port}/api/machine-review/findings/audit?${query.toString()}`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.items.length, 1);
    assert.equal(capturedWhere.rulesetHash, "hash-abc");
    assert.equal(capturedWhere.job.rulesetHash, "hash-abc");
    assert.equal(capturedWhere.job.effectiveAt.gte instanceof Date, true);
    assert.equal(capturedWhere.job.effectiveAt.lte instanceof Date, true);
  });
});

test("GET /api/machine-review/findings/audit supports listType/decision filters", async () => {
  const deps = {
    machineReviewFindingRepo: {
      async findManyForAudit() {
        return [
          createFinding({
            id: 1,
            ruleId: "list:1:1",
            ruleType: "LIST",
            term: "9781",
            normalizationJson: {
              hit: {
                ruleEvidence: {
                  ruleId: "list:1:1",
                  ruleType: "LIST",
                  ruleTrack: "AUTHORITATIVE_METADATA",
                  listType: "BLACKLIST",
                  decisionSemantic: "DENY",
                  matchKey: "9781",
                },
              },
            },
          }),
          createFinding({
            id: 2,
            ruleId: "list:2:2",
            ruleType: "LIST",
            term: "9782",
            normalizationJson: {
              hit: {
                ruleEvidence: {
                  ruleId: "list:2:2",
                  ruleType: "LIST",
                  ruleTrack: "AUTHORITATIVE_METADATA",
                  listType: "WHITELIST",
                  decisionSemantic: "EXEMPT",
                  matchKey: "9782",
                },
              },
            },
          }),
        ];
      },
    },
  };

  await withServer(deps, async ({ port }) => {
    const q1 = new URLSearchParams({ ruleType: "LIST", listType: "BLACKLIST", decision: "PROHIBIT" });
    const r1 = await fetch(`http://127.0.0.1:${port}/api/machine-review/findings/audit?${q1.toString()}`);
    const b1 = await r1.json();
    assert.equal(b1.items.length, 1);
    assert.equal(b1.items[0].findingId, 1);

    const q2 = new URLSearchParams({ ruleType: "LIST", listType: "WHITELIST", decision: "EXEMPT" });
    const r2 = await fetch(`http://127.0.0.1:${port}/api/machine-review/findings/audit?${q2.toString()}`);
    const b2 = await r2.json();
    assert.equal(b2.items.length, 1);
    assert.equal(b2.items[0].findingId, 2);
  });
});

test("GET /api/machine-review/findings/audit supports pagination", async () => {
  const deps = {
    machineReviewFindingRepo: {
      async findManyForAudit() {
        return [
          createFinding({ id: 1, createdAt: new Date("2026-02-03T00:00:00.000Z") }),
          createFinding({ id: 2, createdAt: new Date("2026-02-02T00:00:00.000Z") }),
          createFinding({ id: 3, createdAt: new Date("2026-02-01T00:00:00.000Z") }),
        ];
      },
    },
  };

  await withServer(deps, async ({ port }) => {
    const query = new URLSearchParams({ page: "2", pageSize: "1" });
    const res = await fetch(`http://127.0.0.1:${port}/api/machine-review/findings/audit?${query.toString()}`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body.pageInfo, { page: 2, pageSize: 1, total: 3 });
    assert.equal(body.items.length, 1);
    assert.equal(body.items[0].findingId, 2);
  });
});
