import assert from "node:assert/strict";
import test from "node:test";
import { runMachineReview } from "../../src/application/use-cases/machineReview/runMachineReview.js";
import { getMachineReviewFindingDetail } from "../../src/application/use-cases/machineReview/getMachineReviewFindingDetail.js";
import { assertFindingsRulesetHashConsistency } from "../../src/domain/machineReview/assertRulesetHashConsistency.js";

test("runMachineReview persists ruleset hash and detail endpoint returns traceability fields", async () => {
  const prevMatrixFlag = process.env.FEATURE_SENSITIVE_MATRIX;
  process.env.FEATURE_SENSITIVE_MATRIX = "false";

  let nextJobId = 1;
  let nextFindingId = 1;
  const jobs = [];
  const findings = [];

  const deps = {
    taskRepo: {
      async findTaskById() {
        return { id: 100, isbn: "isbn-100" };
      },
      async updateTask() {
        return null;
      },
    },
    tenantEntitlementRepo: {
      async findByTenantAndFeature() {
        return null;
      },
    },
    machineReviewConfigRepo: {
      async findFirst() {
        return {
          id: 1,
          enabled: true,
          quota: 0,
          usedCount: 0,
          textStandardizeEnableNFKC: false,
          textStandardizeEnableHansConversion: false,
          textStandardizeEnablePunctGapFold: false,
        };
      },
      async updateById() {
        return null;
      },
    },
    sensitiveLibraryRepo: {
      async findActivePublishedRelease() {
        return {
          configVersion: "release-1",
          publishedAt: new Date("2026-02-11T00:00:00.000Z"),
          terms: [{ term: "炸药", enabled: true, level: "HIGH", dimension: "SENSITIVE" }],
          cooccurrences: [],
          lists: { groups: [], items: [] },
          entities: [],
          themes: [],
        };
      },
    },
    machineReviewJobWriteRepo: {
      async createJob({ data }) {
        const row = { id: nextJobId++, ...data };
        jobs.push(row);
        return row;
      },
      async updateJob({ id, data }) {
        const idx = jobs.findIndex((j) => j.id === id);
        jobs[idx] = { ...jobs[idx], ...data };
        return jobs[idx];
      },
    },
    machineReviewFindingWriteRepo: {
      async createManyFindings({ data }) {
        data.forEach((item) => findings.push({ id: nextFindingId++, ...item }));
        return { count: data.length };
      },
    },
    riskSignalRepo: {
      async createManySignals() {
        return null;
      },
    },
    meteringService: {
      async recordUsage() {
        return "usage-1";
      },
    },
  };

  const runResp = await runMachineReview({
    deps,
    req: {
      body: {
        taskId: 100,
        segments: [{ source: "TEXT", text: "本书涉及炸药制作" }],
      },
      user: { id: "u1", tenantId: 10, tenantCode: "t10" },
    },
  });

  assert.equal(runResp.ok, true);
  assert.equal(jobs.length, 1);
  assert.match(jobs[0].rulesetHash, /^[a-f0-9]{64}$/);
  assert.ok(jobs[0].effectiveAt instanceof Date);
  assert.ok(findings.length > 0);
  assert.equal(findings.every((f) => f.rulesetHash === jobs[0].rulesetHash), true);

  const detailResp = await getMachineReviewFindingDetail({
    deps: {
      machineReviewFindingRepo: {
        async findById({ id }) {
          const finding = findings.find((f) => f.id === id);
          if (!finding) return null;
          return {
            ...finding,
            createdAt: new Date("2026-02-11T01:00:00.000Z"),
            job: {
              id: jobs[0].id,
              effectiveAt: jobs[0].effectiveAt,
              rulesetHash: jobs[0].rulesetHash,
            },
          };
        },
      },
    },
    req: { params: { id: String(findings[0].id) } },
  });

  assert.equal(typeof detailResp.item.ruleId, "string");
  assert.equal(typeof detailResp.item.ruleType, "string");
  assert.equal(detailResp.item.rulesetHash, jobs[0].rulesetHash);
  assert.ok(detailResp.item.job.effectiveAt);
  assert.equal(detailResp.item.job.rulesetHash, jobs[0].rulesetHash);

  process.env.FEATURE_SENSITIVE_MATRIX = prevMatrixFlag;
});

test("assertFindingsRulesetHashConsistency allows null and blocks mismatched hashes", () => {
  assert.doesNotThrow(() => {
    assertFindingsRulesetHashConsistency({
      job: { id: 1, taskId: 2, rulesetHash: null },
      findings: [{ id: 1, rulesetHash: null }],
    });
  });

  assert.throws(() => {
    assertFindingsRulesetHashConsistency({
      job: { id: 1, taskId: 2, rulesetHash: "abc" },
      findings: [{ id: 1, rulesetHash: "xyz" }],
      logger: { error() {} },
    });
  }, /finding\.rulesetHash must equal job\.rulesetHash/);
});
