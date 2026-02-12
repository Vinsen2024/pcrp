import assert from 'node:assert/strict';
import test from 'node:test';

import { normalizeRuleDraftSelector } from '../../src/application/use-cases/machineReview/selectorNormalization.js';
import { buildDraftPayload } from '../../src/application/use-cases/machineReview/ruleDraftHelpers.js';
import { buildRuleSelector, selectorMatchesElement } from '../../src/application/use-cases/bundles/coverageImpact.js';
import { validateSelectorRefs } from '../../src/application/use-cases/machineReview/selectorRefValidation.js';
import { runSelectorMigration } from '../scripts/migrate_rule_selectors.js';
import { runTenantBackfillAudit } from '../scripts/audit_tenant_backfill.js';
import { listMachineReviewFindings } from '../../src/application/use-cases/machineReview/listMachineReviewFindings.js';
import { buildRuleBundlePayload } from '../../src/application/use-cases/bundles/buildRuleBundlePayload.js';

test('normalize_selector_from_legacy_tagIds_to_selector_tag', () => {
  const result = normalizeRuleDraftSelector({ tagIds: ['tag-1', 'tag-2'] }, 'TERM');
  assert.equal(result.normalizedPayload.selector.type, 'TAG');
  assert.deepEqual(result.normalizedPayload.selector.ids, ['tag-1', 'tag-2']);
});

test('normalize_selector_from_legacy_groupId_to_selector_group', () => {
  const result = normalizeRuleDraftSelector({ groupId: 'g-1' }, 'TERM');
  assert.equal(result.normalizedPayload.selector.type, 'GROUP');
  assert.deepEqual(result.normalizedPayload.selector.ids, ['g-1']);
});

test('normalize_selector_conflict_returns_problems', () => {
  const result = normalizeRuleDraftSelector({ tagIds: ['t-1'], groupId: 'g-1' }, 'TERM');
  assert.equal(result.needsManualFix, true);
  assert.equal(result.problems.length > 0, true);
});

test('save_rule_writes_selector_only_no_legacy_fields', () => {
  const payload = buildDraftPayload({ ruleType: 'TERM', body: { elementId: 'TERM:1', tags: ['tag-1'], summary: 's' } });
  assert.equal(typeof payload.selector, 'object');
  assert.equal('tags' in payload, false);
  assert.equal('elementId' in payload, false);
});

test('bundle_build_reads_selector_only', async () => {
  const deps = {
    prisma: {
      sensitiveLibraryTerm: { findMany: async () => [{ id: 1, term: 'alpha', language: 'ZH', aliasesJson: '[]', variantsJson: '[]', synonymsJson: '[]', dimension: 'D1', level: 'HIGH', enabled: true }] },
      sensitiveLibraryCooccurrence: { findMany: async () => [] },
      sensitiveEntity: { findMany: async () => [] },
      sensitiveTheme: { findMany: async () => [] },
      sensitiveListGroup: { findMany: async () => [] },
      sensitiveListItem: { findMany: async () => [] },
      sensitiveTermTag: { findMany: async () => [] },
      sensitiveTermGroup: { findMany: async () => [] },
      sensitiveEntityTag: { findMany: async () => [] },
      sensitiveEntityGroup: { findMany: async () => [] },
      sensitiveThemeTag: { findMany: async () => [] },
      sensitiveThemeGroup: { findMany: async () => [] },
      sensitiveCooccurrenceTag: { findMany: async () => [] },
      sensitiveCooccurrenceGroup: { findMany: async () => [] },
      sensitiveTag: { findMany: async () => [] },
      sensitiveGroup: { findMany: async () => [] },
    },
    machineReviewRuleDraftRepo: {
      listByTenant: async () => [{ id: 'r1', ruleType: 'TERM', status: 'READY', payloadJson: { selector: { type: 'EXPLICIT_LIST', ids: ['TERM:1'] }, elementId: 'TERM:999' } }],
    },
    ruleBundleRepo: { findActive: async () => null },
  };
  const result = await buildRuleBundlePayload({ deps, tenantId: 1 });
  const selector = result.payload.rules[0].selector;
  assert.deepEqual(selector.elementIds, ['TERM:1']);
});

test('coverage_reads_selector_only', () => {
  process.env.RULE_SELECTOR_COMPAT_MODE = '0';
  const selector = buildRuleSelector({
    ruleType: 'TERM',
    payload: {
      selector: { type: 'TAG', ids: ['tag-1'] },
      tags: ['legacy-ignored'],
    },
  });
  assert.equal(selector.selectorType, 'TAG');
  assert.deepEqual(selector.tags, ['tag-1']);
  const matched = selectorMatchesElement(selector, { tags: ['tag-1'], groups: [], elementId: '1', key: 'term:1', raw: {} });
  assert.equal(matched.matched, true);
});

test('selector_ref_validation_reads_selector_only', async () => {
  process.env.RULE_SELECTOR_COMPAT_MODE = '0';
  const deps = {
    prisma: {
      sensitiveLibraryTerm: { findMany: async () => [{ id: 1 }] },
      sensitiveEntity: { findMany: async () => [] },
      sensitiveTheme: { findMany: async () => [] },
      sensitiveLibraryCooccurrence: { findMany: async () => [] },
      sensitiveTag: { findMany: async () => [{ id: 'tag-1' }] },
      sensitiveGroup: { findMany: async () => [] },
    },
  };
  const ok = await validateSelectorRefs({ deps, tenantId: 1, ruleType: 'TERM', payloadJson: { selector: { type: 'TAG', ids: ['tag-1'] }, tagIds: ['legacy-bad'] } });
  assert.equal(ok.ok, true);
});

test('migration_script_dry_run_outputs_report', async () => {
  const prismaClient = {
    machineReviewRuleDraft: {
      findMany: async () => [{ tenantId: 1, id: 'r1', ruleType: 'TERM', payloadJson: { tagIds: ['tag-1'] } }],
    },
  };
  const report = await runSelectorMigration({ prismaClient, dryRun: true, apply: false });
  assert.equal(report.mode, 'dry-run');
  assert.equal(report.totals.scanned, 1);
  assert.equal(report.totals.migrated, 1);
});

test('audit_script_reports_zero_nulls_after_migration', async () => {
  const prismaClient = {
    machineReviewJob: { count: async ({ where } = {}) => (where && 'tenantId' in where ? 0 : 2) },
    machineReviewFinding: { count: async ({ where } = {}) => (where && 'tenantId' in where ? 0 : 3), findMany: async () => [] },
    riskSignal: { count: async ({ where } = {}) => (where && 'tenantId' in where ? 0 : 1) },
  };
  const report = await runTenantBackfillAudit({ prismaClient });
  assert.deepEqual(report.nulls, { jobs: 0, findings: 0, signals: 0 });
});

test('audit_script_detects_mismatch_between_finding_and_job', async () => {
  const prismaClient = {
    machineReviewJob: { count: async ({ where } = {}) => (where && 'tenantId' in where ? 0 : 1) },
    machineReviewFinding: {
      count: async ({ where } = {}) => (where && 'tenantId' in where ? 0 : 1),
      findMany: async () => [{ id: 1, tenantId: 2, job: { id: 9, tenantId: 1 }, task: { id: 1 } }],
    },
    riskSignal: { count: async ({ where } = {}) => (where && 'tenantId' in where ? 0 : 0) },
  };
  const report = await runTenantBackfillAudit({ prismaClient });
  assert.equal(report.mismatches.total, 1);
});

test('fix_mode_repairs_mismatch', async () => {
  const updates = [];
  const prismaClient = {
    machineReviewJob: { count: async ({ where } = {}) => (where && 'tenantId' in where ? 0 : 1) },
    machineReviewFinding: {
      count: async ({ where } = {}) => (where && 'tenantId' in where ? 0 : 1),
      findMany: async () => [{ id: 1, tenantId: 2, job: { id: 9, tenantId: 1 }, task: { id: 1 } }],
      update: async (args) => { updates.push(args); return args; },
    },
    riskSignal: { count: async ({ where } = {}) => (where && 'tenantId' in where ? 0 : 0) },
    machineReviewDataQuarantine: { create: async () => null },
  };
  const report = await runTenantBackfillAudit({ prismaClient, fix: true });
  assert.equal(report.fixApplied, 1);
  assert.equal(updates.length, 1);
});

test('quarantine_mode_records_unfixable_rows', async () => {
  const quarantined = [];
  const prismaClient = {
    machineReviewJob: { count: async ({ where } = {}) => (where && 'tenantId' in where ? 0 : 1) },
    machineReviewFinding: {
      count: async ({ where } = {}) => (where && 'tenantId' in where ? 0 : 1),
      findMany: async () => [{ id: 1, tenantId: 2, job: { id: 9, tenantId: 1 }, task: { id: 1 } }],
      update: async () => null,
    },
    riskSignal: { count: async ({ where } = {}) => (where && 'tenantId' in where ? 0 : 0) },
    machineReviewDataQuarantine: { create: async (args) => { quarantined.push(args); return args; } },
  };
  const report = await runTenantBackfillAudit({ prismaClient, quarantine: true });
  assert.equal(report.quarantined, 1);
  assert.equal(quarantined.length, 1);
});

test('tenant_scoped_query_excludes_quarantined', async () => {
  const deps = {
    machineReviewFindingRepo: {
      findManyWithFeedbacks: async () => [{ id: 1, bundleId: null, feedbacks: [], createdAt: new Date(), jobId: 1, taskId: 1, source: 'TEXT', field: null, dimension: 'D', term: 'x', variant: null, context: null, chapter: null, page: null, paragraph: null, offsetStart: null, offsetEnd: null }],
    },
    prisma: {
      machineReviewDataQuarantine: { findMany: async () => [{ recordId: 1 }] },
      ruleBundle: { findMany: async () => [] },
    },
  };
  const resp = await listMachineReviewFindings({ deps, req: { user: { tenantId: 1 }, query: { taskId: '1' } } });
  assert.equal(resp.items.length, 0);
});
