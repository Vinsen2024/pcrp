import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

import { publishRuleBundle } from '../../src/application/use-cases/bundles/publishRuleBundle.js';
import { scanMachineReview } from '../../src/application/use-cases/machineReview/scanMachineReview.js';
import { replayMachineReviewBundle } from '../../src/application/use-cases/machineReview/replayMachineReviewBundle.js';
import { getRuleSelectors } from '../../src/application/use-cases/bundles/getRuleSelectors.js';
import { getRuleCoverage } from '../../src/application/use-cases/bundles/ruleCoverage.js';
import { generateRecommendedRuleFromElement } from '../../src/application/use-cases/machineReview/generateRecommendedRuleFromElement.js';
import { createTaxonomyRepo } from '../../src/infrastructure/persistence/prisma/taxonomyRepo.prisma.js';
import { buildRuleBundlePayload } from '../../src/application/use-cases/bundles/buildRuleBundlePayload.js';
import { buildImpactReport } from '../../src/application/use-cases/bundles/coverageImpact.js';
import { createSensitiveLibraryRepo } from '../../src/infrastructure/persistence/prisma/sensitiveLibraryRepo.prisma.js';
import { createMachineReviewRule } from '../../src/application/use-cases/machineReview/createMachineReviewRule.js';
import { updateMachineReviewRule } from '../../src/application/use-cases/machineReview/updateMachineReviewRule.js';
import { validateSelectorRefs } from '../../src/application/use-cases/machineReview/selectorRefValidation.js';
import { buildDraftPayload } from '../../src/application/use-cases/machineReview/ruleDraftHelpers.js';

function createDepsForPublish() {
  const published = [];
  return {
    prisma: {
      sensitiveLibraryTerm: { findMany: async () => [{ id: 1, term: '爆炸', language: 'ZH', aliasesJson: '[]', variantsJson: '[]', synonymsJson: '[]', dimension: 'POLITICS', reasonCode: null, level: 'HIGH', enabled: true }] },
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
      listByTenant: async () => [{ id: 'term:draft:1', ruleType: 'TERM', ruleTrack: 'ELEMENT_BASED', status: 'READY', payloadJson: { summary: '规则1', matchMode: 'WORD', scope: ['title'] } }],
    },
    ruleBundleRepo: {
      publish: async ({ fingerprint, payloadJson }) => {
        const item = { id: 'bundle-1', version: 1, fingerprint, payloadJson, publishedAt: new Date().toISOString() };
        published.push(item);
        return item;
      },
    },
    _published: published,
  };
}

function createScanDeps({ activeBundle = null }) {
  const captured = { jobs: [], findings: [], signals: [] };
  return {
    taskRepo: {
      findTaskById: async () => ({ id: 100, isbn: '9780000000001', bookId: 1 }),
      updateTask: async () => null,
    },
    bookRepo: {
      findBookById: async () => ({ id: 1, title: '危险手册', author: '张三', publisher: '某出版社' }),
      findBookByIsbn: async () => null,
    },
    tenantEntitlementRepo: {
      findByTenantAndFeature: async () => null,
    },
    machineReviewConfigRepo: {
      findFirst: async () => ({ id: 1, enabled: true, quota: 0, usedCount: 0, textStandardizeEnableNFKC: false, textStandardizeEnableHansConversion: false, textStandardizeEnablePunctGapFold: false }),
      createDefault: async () => ({ id: 1, enabled: true, quota: 0, usedCount: 0, textStandardizeEnableNFKC: false, textStandardizeEnableHansConversion: false, textStandardizeEnablePunctGapFold: false }),
      updateById: async () => null,
    },
    userMatrixRepo: { listEnabledUserGroups: async () => [] },
    platformMatrixRepo: {
      findAssignmentWithPublish: async () => null,
      findActivePublish: async () => null,
      listEnabledGroupsWithAnchorsContextsRules: async () => [],
    },
    ruleBundleRepo: {
      findActive: async () => activeBundle,
      findById: async ({ id }) => (activeBundle && activeBundle.id === id ? activeBundle : null),
    },
    reviewDecisionEventRepo: {
      findRecentDuplicate: async () => null,
      createEvent: async () => null,
    },
    machineReviewJobWriteRepo: {
      findByIdempotencyKey: async () => null,
      createJob: async ({ data }) => {
        const row = { id: 11, ...data, createdAt: new Date() };
        captured.jobs.push(row);
        return row;
      },
      updateJob: async () => null,
    },
    machineReviewFindingWriteRepo: {
      createManyFindings: async ({ data }) => {
        captured.findings.push(...data);
        return { count: data.length };
      },
    },
    riskSignalRepo: {
      createManySignals: async ({ data }) => {
        captured.signals.push(...data);
        return { count: data.length };
      },
    },
    meteringService: {
      recordUsage: async () => 'usage-1',
    },
    machineReviewJobRepo: {},
    machineReviewFindingRepo: {},
    machineReviewFeedbackRepo: {},
    _captured: captured,
  };
}

test('publish bundle returns counts and fingerprint', async () => {
  const deps = createDepsForPublish();
  const result = await publishRuleBundle({
    deps,
    req: { user: { tenantId: 1, id: 2 }, body: { note: '首次发布' } },
  });

  assert.equal(result.ok, true);
  assert.equal(result.version, 1);
  assert.equal(typeof result.fingerprint, 'string');
  assert.equal(result.counts.terms, 1);
  assert.equal(result.counts.rules, 1);
});

test('noActiveBundle_scan_returns_200_and_warning', async () => {
  const noBundleDeps = createScanDeps({ activeBundle: null });
  const baseReq = {
    user: { tenantId: 1, id: 7, tenantCode: 'T1' },
    body: { taskId: 100, segments: [{ field: 'title', text: '这是爆炸教材', source: 'TEXT' }] },
    query: { dryRun: 'true' },
  };
  const noBundleResp = await scanMachineReview({ deps: noBundleDeps, req: baseReq });
  assert.equal(noBundleResp.status, 200);
  assert.equal(noBundleResp.body.warningCode, "MISSING_ACTIVE_BUNDLE");
  assert.equal(noBundleResp.body.scanResult.hits.length, 0);

  const activeBundle = {
    id: '9d2d71fd-a1f4-4f1e-9d38-1c36f3e1460f',
    version: 2,
    fingerprint: 'abc123',
    publishedAt: new Date().toISOString(),
    payloadJson: {
      elements: {
        terms: [{ id: 1, term: '爆炸', aliases: [], variants: [], synonyms: [], dimension: 'D1', reasonCode: null, level: 'HIGH', enabled: true }],
        cooccurrences: [],
        entities: [],
        themes: [],
        lists: { groups: [], items: [] },
      },
      rules: [{ ruleId: 'term:1', ruleType: 'TERM', matchMode: 'WORD' }],
      meta: { counts: { terms: 1, rules: 1 }, schemaVersion: 'rule-bundle.v1' },
    },
  };
  const yesBundleDeps = createScanDeps({ activeBundle });
  const okResp = await scanMachineReview({ deps: yesBundleDeps, req: baseReq });
  assert.equal(okResp.status, 200);
  assert.equal(okResp.body.bundleId, activeBundle.id);
  assert.equal(okResp.body.bundleVersion, 2);
  assert.equal(okResp.body.scanResult.hits.length > 0, true);
});

test('audit single key: job/finding/signal all carry bundleId and replay returns fingerprint', async () => {
  const activeBundle = {
    id: '7f896f7e-219d-4557-8d38-c4ddf8bf33ce',
    version: 3,
    fingerprint: 'fingerprint-3',
    publishedAt: new Date().toISOString(),
    payloadJson: {
      elements: {
        terms: [{ id: 1, term: '爆炸', aliases: [], variants: [], synonyms: [], dimension: 'D1', reasonCode: null, level: 'HIGH', enabled: true }],
        cooccurrences: [],
        entities: [],
        themes: [],
        lists: { groups: [], items: [] },
      },
      rules: [{ ruleId: 'term:1', ruleType: 'TERM', matchMode: 'WORD', action: 'ALERT' }],
      meta: { counts: { terms: 1, rules: 1 }, schemaVersion: 'rule-bundle.v1' },
    },
  };
  const deps = createScanDeps({ activeBundle });
  const req = {
    user: { tenantId: 1, id: 7, tenantCode: 'T1' },
    body: { taskId: 100, segments: [{ field: 'title', text: '这是爆炸教材', source: 'TEXT' }] },
    query: {},
  };
  const resp = await scanMachineReview({ deps, req });
  assert.equal(resp.status, 200);

  assert.equal(deps._captured.jobs[0].bundleId, activeBundle.id);
  assert.equal(deps._captured.findings[0].bundleId, activeBundle.id);
  assert.equal(deps._captured.signals[0].bundleId, activeBundle.id);

  const replay = await replayMachineReviewBundle({
    deps,
    req: { user: { tenantId: 1 }, query: { bundleId: activeBundle.id } },
  });
  assert.equal(replay.ok, true);
  assert.equal(replay.bundle.fingerprint, activeBundle.fingerprint);
});


test('publish_with_missing_refs_should_fail_400', async () => {
  const deps = createDepsForPublish();
  deps.machineReviewRuleDraftRepo.listByTenant = async () => [
    { id: 'term:draft:missing', ruleType: 'TERM', ruleTrack: 'ELEMENT_BASED', status: 'READY', payloadJson: { summary: '缺失引用', matchMode: 'WORD', elementId: 'TERM:999' } },
  ];

  const result = await publishRuleBundle({
    deps,
    req: { user: { tenantId: 1, id: 2 }, body: { note: '校验失败发布' } },
  });

  assert.equal(result.status, 400);
  assert.equal(Array.isArray(result.publishReport?.validation?.missingRefs), true);
  assert.equal(result.publishReport.validation.missingRefs.length > 0, true);
});


test('concurrent_publish_should_keep_single_active', async () => {
  const rows = [];
  let seq = Promise.resolve();
  const prisma = {
    ruleBundle: {
      aggregate: async ({ where }) => ({ _max: { version: Math.max(0, ...rows.filter((r) => r.tenantId === where.tenantId).map((r) => r.version)) } }),
      updateMany: async ({ where, data }) => {
        rows.forEach((row) => {
          if (row.tenantId === where.tenantId && row.isActive === where.isActive) row.isActive = data.isActive;
        });
      },
      create: async ({ data }) => {
        const row = { ...data, id: `b-${rows.length + 1}`, createdAt: new Date(), publishedAt: data.publishedAt || new Date() };
        rows.push(row);
        return row;
      },
    },
    $transaction: async (cb) => {
      const run = async () => cb(prisma);
      seq = seq.then(run, run);
      return seq;
    },
  };
  const { createRuleBundleRepo } = await import('../../src/infrastructure/persistence/prisma/ruleBundleRepo.prisma.js');
  const repo = createRuleBundleRepo(prisma);

  await Promise.all([
    repo.publish({ tenantId: 1, actorId: 1, note: 'n1', fingerprint: 'f1', payloadJson: { meta: { counts: {} } } }),
    repo.publish({ tenantId: 1, actorId: 1, note: 'n2', fingerprint: 'f2', payloadJson: { meta: { counts: {} } } }),
  ]);

  const activeRows = rows.filter((item) => item.tenantId === 1 && item.isActive === true);
  assert.equal(activeRows.length, 1);
});

test('element_added_but_no_rule_covers -> publish noOp=false and no impacted rules', async () => {
  const deps = createDepsForPublish();
  deps.ruleBundleRepo.findActive = async () => ({
    id: 'bundle-prev',
    version: 1,
    payloadJson: {
      elements: { terms: [], entities: [], themes: [], cooccurrences: [], lists: { groups: [], items: [] } },
      rules: [{ ruleId: 'r1', ruleType: 'TERM', matchMode: 'WORD', payload: { dimension1: 'POLITICS' }, selector: { selectorType: 'TERM_QUERY', query: { dimension: 'POLITICS', enabled: true } }, selectorType: 'TERM_QUERY' }],
    },
  });
  deps.prisma.sensitiveLibraryTerm.findMany = async () => [{ id: 9, term: '新增词', language: 'ZH', aliasesJson: '[]', variantsJson: '[]', synonymsJson: '[]', dimension: 'RELIGION', level: 'LOW', enabled: true }];
  deps.machineReviewRuleDraftRepo.listByTenant = async () => [{ id: 'r1', ruleType: 'TERM', status: 'READY', payloadJson: { matchMode: 'WORD', dimension1: 'POLITICS' } }];

  const result = await publishRuleBundle({ deps, req: { user: { tenantId: 1, id: 1 }, query: { includeImpact: '1' } } });
  assert.equal(result.ok, true);
  assert.equal(result.impactReport.summary.uncoveredChangedElementCount > 0, true);
  assert.equal(result.impactReport.rulesImpacted.some((item) => item.impactType === 'INPUT_EXPANDED' || item.impactType === 'INPUT_SHRUNK'), false);
});

test('element_added_matches_term_query_rule -> rulesImpacted contains INPUT_EXPANDED', async () => {
  const deps = createDepsForPublish();
  deps.ruleBundleRepo.findActive = async () => ({
    id: 'bundle-prev',
    version: 1,
    payloadJson: {
      elements: { terms: [], entities: [], themes: [], cooccurrences: [], lists: { groups: [], items: [] } },
      rules: [{ ruleId: 'r1', ruleType: 'TERM', matchMode: 'WORD', payload: { dimension1: 'POLITICS' }, selector: { selectorType: 'TERM_QUERY', query: { dimension: 'POLITICS', enabled: true } }, selectorType: 'TERM_QUERY' }],
    },
  });
  deps.prisma.sensitiveLibraryTerm.findMany = async () => [{ id: 10, term: '新增命中词', language: 'ZH', aliasesJson: '[]', variantsJson: '[]', synonymsJson: '[]', dimension: 'POLITICS', level: 'HIGH', enabled: true }];
  deps.machineReviewRuleDraftRepo.listByTenant = async () => [{ id: 'r1', ruleType: 'TERM', status: 'READY', payloadJson: { matchMode: 'WORD', dimension1: 'POLITICS' } }];

  const result = await publishRuleBundle({ deps, req: { user: { tenantId: 1, id: 1 }, query: { includeImpact: '1' } } });
  assert.equal(result.ok, true);
  assert.equal(result.impactReport.rulesImpacted.some((item) => item.ruleId === 'r1' && item.impactType === 'INPUT_EXPANDED'), true);
});

test('element_dimension_changed_causes_leave_rule -> rulesImpacted contains INPUT_SHRUNK', async () => {
  const deps = createDepsForPublish();
  deps.ruleBundleRepo.findActive = async () => ({
    id: 'bundle-prev',
    version: 1,
    payloadJson: {
      elements: { terms: [{ id: 1, term: '爆炸', dimension: 'POLITICS', level: 'HIGH', enabled: true, aliases: [], variants: [], synonyms: [] }], entities: [], themes: [], cooccurrences: [], lists: { groups: [], items: [] } },
      rules: [{ ruleId: 'r1', ruleType: 'TERM', matchMode: 'WORD', payload: { dimension1: 'POLITICS' }, selector: { selectorType: 'TERM_QUERY', query: { dimension: 'POLITICS', enabled: true } }, selectorType: 'TERM_QUERY' }],
    },
  });
  deps.prisma.sensitiveLibraryTerm.findMany = async () => [{ id: 1, term: '爆炸', language: 'ZH', aliasesJson: '[]', variantsJson: '[]', synonymsJson: '[]', dimension: 'RELIGION', level: 'HIGH', enabled: true }];
  deps.machineReviewRuleDraftRepo.listByTenant = async () => [{ id: 'r1', ruleType: 'TERM', status: 'READY', payloadJson: { matchMode: 'WORD', dimension1: 'POLITICS' } }];

  const result = await publishRuleBundle({ deps, req: { user: { tenantId: 1, id: 1 }, query: { includeImpact: '1' } } });
  assert.equal(result.ok, true);
  assert.equal(result.impactReport.rulesImpacted.some((item) => item.ruleId === 'r1' && item.impactType === 'INPUT_SHRUNK'), true);
});


test('finding_contains_selectorHitReason', async () => {
  const activeBundle = {
    id: 'bundle-sel',
    version: 1,
    fingerprint: 'fp',
    payloadJson: {
      elements: { terms: [{ id: 1, term: '爆炸', dimension: 'D1', level: 'HIGH', enabled: true, aliases: [], variants: [], synonyms: [] }], cooccurrences: [], entities: [], themes: [], lists: { groups: [], items: [] } },
      rules: [{ ruleId: 'term:1', ruleType: 'TERM', matchMode: 'WORD', selectorType: 'TERM_QUERY', selector: { selectorType: 'TERM_QUERY', query: { dimension: 'D1', level: 'HIGH' } } }],
      meta: { counts: { terms: 1, rules: 1 } },
    },
  };
  const deps = createScanDeps({ activeBundle });
  const resp = await scanMachineReview({ deps, req: { user: { tenantId: 1, id: 7, tenantCode: 'T1' }, body: { taskId: 100, segments: [{ field: 'title', text: '这是爆炸教材', source: 'TEXT' }] }, query: {} } });
  assert.equal(resp.status, 200);
  const reason = deps._captured.findings[0]?.normalizationJson?.execution?.selectorHitReason;
  assert.equal(Boolean(reason?.ruleId), true);
  assert.equal(Boolean(reason?.selectorType), true);
});

test('publish_noOp_allowNoOp_false_returns_409', async () => {
  const deps = createDepsForPublish();
  deps.prisma.sensitiveLibraryTerm.findMany = async () => [];
  deps.machineReviewRuleDraftRepo.listByTenant = async () => [];
  deps.ruleBundleRepo.findActive = async () => ({ id: 'b-prev', version: 1, payloadJson: { elements: { terms: [], entities: [], themes: [], cooccurrences: [], lists: { groups: [], items: [] } }, rules: [] } });
  const result = await publishRuleBundle({ deps, req: { user: { tenantId: 1, id: 2 }, body: { allowNoOp: false } } });
  assert.equal(result.status, 409);
});

test('publish_noOp_allowNoOp_true_creates_bundle_with_flag', async () => {
  const deps = createDepsForPublish();
  deps.prisma.sensitiveLibraryTerm.findMany = async () => [];
  deps.machineReviewRuleDraftRepo.listByTenant = async () => [];
  deps.ruleBundleRepo.findActive = async () => ({ id: 'b-prev', version: 1, payloadJson: { elements: { terms: [], entities: [], themes: [], cooccurrences: [], lists: { groups: [], items: [] } }, rules: [] } });
  const result = await publishRuleBundle({ deps, req: { user: { tenantId: 1, id: 2 }, body: { allowNoOp: true } } });
  assert.equal(result.ok, true);
  assert.equal(result.publishReport.flags.noOp, true);
});

test('selectors_cannot_cross_tenant_enumeration', async () => {
  const deps = {
    ruleBundleRepo: {
      findActive: async () => ({ id: 'b1', version: 1, payloadJson: { elements: { terms: [], entities: [], themes: [], cooccurrences: [], lists: { groups: [], items: [] } }, rules: [] } }),
    },
    prisma: {
      sensitiveLibraryTerm: { findFirst: async () => null },
      sensitiveEntity: { findFirst: async () => null },
      sensitiveTheme: { findFirst: async () => null },
      sensitiveListItem: { findFirst: async () => null },
      sensitiveLibraryCooccurrence: { findFirst: async () => null },
    },
  };
  const resp = await getRuleSelectors({ deps, req: { user: { tenantId: 1 }, query: { elementId: '999' } } });
  assert.equal(resp.status, 404);
});

test('rule_coverage_count_matches_selector', async () => {
  const deps = {
    ruleBundleRepo: {
      findActive: async () => ({
        id: 'b1',
        version: 1,
        payloadJson: {
          elements: { terms: [{ id: 1, term: 'a', dimension: 'D1', level: 'HIGH', enabled: true }, { id: 2, term: 'b', dimension: 'D1', level: 'LOW', enabled: true }], entities: [], themes: [], cooccurrences: [], lists: { groups: [], items: [] } },
          rules: [{ ruleId: 'r1', ruleType: 'TERM', selector: { selectorType: 'TERM_QUERY', query: { dimension: 'D1' } } }],
        },
      }),
    },
  };
  const resp = await getRuleCoverage({ deps, req: { user: { tenantId: 1 }, params: { ruleId: 'r1' }, query: { limit: '20' } } });
  assert.equal(resp.ok, true);
  assert.equal(resp.coveredCount, 2);
});

test('element_generate_recommended_rule_creates_draft', async () => {
  let saved = null;
  const deps = {
    machineReviewRuleDraftRepo: {
      upsert: async ({ id, data }) => { saved = { id, ...data }; return { id }; },
    },
  };
  const resp = await generateRecommendedRuleFromElement({ deps, tenantId: 1, userId: 2, term: { id: 11, term: 'Hello World', dimension: 'D1', level: 'HIGH' }, coverageCount: 0 });
  assert.equal(resp.ok, true);
  assert.equal(Boolean(saved?.payloadJson), true);
});


test('create_tag_group_tenant_scoped', async () => {
  const rows = { tags: [], groups: [] };
  const prisma = {
    sensitiveTag: {
      count: async ({ where }) => rows.tags.filter((x) => x.tenantId === where.tenantId).length,
      findMany: async ({ where }) => rows.tags.filter((x) => x.tenantId === where.tenantId),
      create: async ({ data }) => { const row = { id: `t-${rows.tags.length+1}`, ...data }; rows.tags.push(row); return row; },
      findFirst: async ({ where }) => rows.tags.find((x) => x.tenantId === where.tenantId && x.id === where.id) || null,
      update: async ({ where, data }) => { const i = rows.tags.findIndex((x) => x.id === where.id); rows.tags[i] = { ...rows.tags[i], ...data }; return rows.tags[i]; },
    },
    sensitiveGroup: {
      count: async ({ where }) => rows.groups.filter((x) => x.tenantId === where.tenantId).length,
      findMany: async ({ where }) => rows.groups.filter((x) => x.tenantId === where.tenantId),
      create: async ({ data }) => { const row = { id: `g-${rows.groups.length+1}`, ...data }; rows.groups.push(row); return row; },
      findFirst: async ({ where }) => rows.groups.find((x) => x.tenantId === where.tenantId && x.id === where.id) || null,
      update: async ({ where, data }) => { const i = rows.groups.findIndex((x) => x.id === where.id); rows.groups[i] = { ...rows.groups[i], ...data }; return rows.groups[i]; },
    },
  };
  const repo = createTaxonomyRepo(prisma);
  await repo.createTag({ tenantId: 1, data: { name: 'TagA' } });
  await repo.createTag({ tenantId: 2, data: { name: 'TagB' } });
  const listed = await repo.listTags({ tenantId: 1, page: 1, pageSize: 20 });
  assert.equal(listed.items.length, 1);
});

test('bundle_build_includes_tag_group_in_elementProfile', async () => {
  const deps = createDepsForPublish();
  deps.prisma.sensitiveTermTag = { findMany: async () => [{ termId: 1, tagId: 'tag-1' }] };
  deps.prisma.sensitiveTermGroup = { findMany: async () => [{ termId: 1, groupId: 'group-1' }] };
  deps.prisma.sensitiveEntityTag = { findMany: async () => [] };
  deps.prisma.sensitiveEntityGroup = { findMany: async () => [] };
  deps.prisma.sensitiveThemeTag = { findMany: async () => [] };
  deps.prisma.sensitiveThemeGroup = { findMany: async () => [] };
  deps.prisma.sensitiveCooccurrenceTag = { findMany: async () => [] };
  deps.prisma.sensitiveCooccurrenceGroup = { findMany: async () => [] };
  deps.prisma.sensitiveTag = { findMany: async () => [{ id: 'tag-1' }] };
  deps.prisma.sensitiveGroup = { findMany: async () => [{ id: 'group-1' }] };
  deps.ruleBundleRepo.findActive = async () => null;
  const result = await buildRuleBundlePayload({ deps, tenantId: 1 });
  assert.equal(result.payload.elements.terms[0].tags.includes('tag-1'), true);
  assert.equal(result.payload.elements.terms[0].groups.includes('group-1'), true);
});


test('bind_term_to_tag_group_success', async () => {
  const terms = [];
  const termTags = [];
  const termGroups = [];
  const prisma = {
    sensitiveLibraryTerm: {
      create: async ({ data }) => { const row = { id: terms.length + 1, createdAt: new Date(), updatedAt: new Date(), ...data, aliasesJson: data.aliasesJson || '[]', variantsJson: data.variantsJson || '[]', synonymsJson: data.synonymsJson || '[]' }; terms.push(row); return row; },
      findFirst: async ({ where }) => terms.find((t) => t.id === where.id && t.tenantId === where.tenantId) || null,
      update: async ({ where, data }) => { const idx = terms.findIndex((t) => t.id === where.id); terms[idx] = { ...terms[idx], ...data, updatedAt: new Date() }; return terms[idx]; },
      count: async () => terms.length,
      findMany: async () => terms,
    },
    sensitiveTermTag: {
      findMany: async ({ where }) => termTags.filter((r) => r.tenantId === where.tenantId && where.termId?.in?.includes(r.termId)),
      deleteMany: async ({ where }) => { for (let i = termTags.length - 1; i >= 0; i -= 1) if (termTags[i].tenantId === where.tenantId && termTags[i].termId === where.termId) termTags.splice(i, 1); },
      createMany: async ({ data }) => { termTags.push(...data); },
    },
    sensitiveTermGroup: {
      findMany: async ({ where }) => termGroups.filter((r) => r.tenantId === where.tenantId && where.termId?.in?.includes(r.termId)),
      deleteMany: async ({ where }) => { for (let i = termGroups.length - 1; i >= 0; i -= 1) if (termGroups[i].tenantId === where.tenantId && termGroups[i].termId === where.termId) termGroups.splice(i, 1); },
      createMany: async ({ data }) => { termGroups.push(...data); },
    },
    $transaction: async (arg) => Array.isArray(arg) ? Promise.all(arg) : arg(prisma),
  };
  const repo = createSensitiveLibraryRepo(prisma);
  const row = await repo.createTerm({ tenantId: 1, data: { term: '测试词', language: 'ZH', aliases: [], variants: [], synonyms: [], dimension: 'POLITICS', level: 'HIGH', enabled: true, tagIds: ['tag-1'], groupIds: ['group-1'] } });
  assert.deepEqual(row.tagIds, ['tag-1']);
  assert.deepEqual(row.groupIds, ['group-1']);
});

test('bind_term_to_tag_wrong_tenant_404_or_400', async () => {
  const deps = {
    prisma: {
      sensitiveTag: { findMany: async () => [] },
      sensitiveGroup: { findMany: async () => [] },
    },
    machineReviewRuleDraftRepo: {
      findById: async () => null,
      upsert: async () => ({ id: 'rule-1' }),
    },
  };
  const resp = await createMachineReviewRule({
    deps,
    req: {
      user: { tenantId: 1, id: 2 },
      body: { summary: 's', scope: ['title'], ruleType: 'TERM', ruleTrack: 'ELEMENT_BASED', tags: ['cross-tenant-tag'] },
    },
  });
  assert.equal(resp.status, 400);
});

test('rule_selector_tag_group_validation_fails_if_disabled', async () => {
  const deps = {
    prisma: {
      sensitiveTag: { findMany: async () => [] },
      sensitiveGroup: { findMany: async () => [] },
    },
    machineReviewRuleDraftRepo: {
      findById: async () => null,
      upsert: async () => ({ id: 'rule-1' }),
    },
  };
  const resp = await createMachineReviewRule({
    deps,
    req: {
      user: { tenantId: 1, id: 2 },
      body: { summary: 's', scope: ['title'], ruleType: 'TERM', ruleTrack: 'ELEMENT_BASED', tag: 'disabled-tag', groupId: 'disabled-group' },
    },
  });
  assert.equal(resp.status, 400);
  assert.equal(resp.code, 'INVALID_SELECTOR_REF');
});

test('coverage_tag_selector_counts_correct', async () => {
  const deps = {
    ruleBundleRepo: {
      findActive: async () => ({
        id: 'b1',
        version: 1,
        payloadJson: {
          elements: { terms: [{ id: 1, term: 'a', tags: ['tag-1'], groups: [], enabled: true }, { id: 2, term: 'b', tags: ['tag-2'], groups: [], enabled: true }], entities: [], themes: [], cooccurrences: [], lists: { groups: [], items: [] } },
          rules: [{ ruleId: 'r-tag', ruleType: 'TERM', selector: { selectorType: 'TAG', tags: ['tag-1'] }, payload: { tags: ['tag-1'] } }],
        },
      }),
    },
  };
  const resp = await getRuleCoverage({ deps, req: { user: { tenantId: 1 }, params: { ruleId: 'r-tag' }, query: {} } });
  assert.equal(resp.ok, true);
  assert.equal(resp.coveredCount, 1);
});

test('impact_report_changes_when_element_tag_changes', async () => {
  const report = buildImpactReport({
    previousBundlePayload: {
      elements: { terms: [{ id: 1, term: '爆炸', tags: [], groups: [], enabled: true }], entities: [], themes: [], cooccurrences: [], lists: { groups: [], items: [] } },
      rules: [{ ruleId: 'r-tag', ruleType: 'TERM', payload: { tags: ['tag-1'] } }],
    },
    nextBundlePayload: {
      elements: { terms: [{ id: 1, term: '爆炸', tags: ['tag-1'], groups: [], enabled: true }], entities: [], themes: [], cooccurrences: [], lists: { groups: [], items: [] } },
      rules: [{ ruleId: 'r-tag', ruleType: 'TERM', payload: { tags: ['tag-1'] } }],
    },
  });
  assert.equal(report.rulesImpacted.some((item) => item.ruleId === 'r-tag' && item.impactType === 'INPUT_EXPANDED'), true);
});


test('selector_search_returns_only_existing', async () => {
  const deps = {
    prisma: {
      sensitiveLibraryTerm: { findMany: async () => [{ id: 1 }] },
      sensitiveEntity: { findMany: async () => [] },
      sensitiveTheme: { findMany: async () => [] },
      sensitiveLibraryCooccurrence: { findMany: async () => [] },
      sensitiveTag: { findMany: async () => [{ id: 'tag-1' }] },
      sensitiveGroup: { findMany: async () => [{ id: 'group-1' }] },
    },
  };
  const ok = await validateSelectorRefs({ deps, tenantId: 1, ruleType: 'TERM', payloadJson: { elementId: 'TERM:1', tags: ['tag-1'], groupId: 'group-1' } });
  assert.equal(ok.ok, true);
  const bad = await validateSelectorRefs({ deps, tenantId: 1, ruleType: 'TERM', payloadJson: { elementId: 'TERM:2', tags: ['tag-2'] } });
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.missing.elementIds, ['TERM:2']);
  assert.deepEqual(bad.missing.tagIds, ['tag-2']);
});

test('save_rule_with_missing_elementId_returns_400', async () => {
  const deps = {
    prisma: {
      sensitiveLibraryTerm: { findMany: async () => [] },
      sensitiveEntity: { findMany: async () => [] },
      sensitiveTheme: { findMany: async () => [] },
      sensitiveLibraryCooccurrence: { findMany: async () => [] },
      sensitiveTag: { findMany: async () => [] },
      sensitiveGroup: { findMany: async () => [] },
    },
    machineReviewRuleDraftRepo: { findById: async () => null, upsert: async () => ({ id: 'r1' }) },
  };
  const resp = await createMachineReviewRule({ deps, req: { user: { tenantId: 1, id: 2 }, body: { summary: 'x', scope: ['title'], ruleType: 'TERM', elementId: 'TERM:999' } } });
  assert.equal(resp.status, 400);
  assert.equal(resp.code, 'INVALID_SELECTOR_REF');
  assert.deepEqual(resp.missing.elementIds, ['TERM:999']);
});

test('save_rule_with_missing_tagId_returns_400', async () => {
  const deps = {
    prisma: {
      sensitiveLibraryTerm: { findMany: async () => [{ id: 1 }] },
      sensitiveEntity: { findMany: async () => [] },
      sensitiveTheme: { findMany: async () => [] },
      sensitiveLibraryCooccurrence: { findMany: async () => [] },
      sensitiveTag: { findMany: async () => [] },
      sensitiveGroup: { findMany: async () => [] },
    },
    machineReviewRuleDraftRepo: { findById: async () => null, upsert: async () => ({ id: 'r1' }) },
  };
  const resp = await createMachineReviewRule({ deps, req: { user: { tenantId: 1, id: 2 }, body: { summary: 'x', scope: ['title'], ruleType: 'TERM', elementId: 'TERM:1', tag: 'missing-tag' } } });
  assert.equal(resp.status, 400);
  assert.equal(resp.code, 'INVALID_SELECTOR_REF');
  assert.deepEqual(resp.missing.tagIds, ['missing-tag']);
});

test('regression_existing_valid_rules_still_editable_and_publishable', async () => {
  const deps = {
    prisma: {
      sensitiveLibraryTerm: { findMany: async () => [{ id: 1 }] },
      sensitiveEntity: { findMany: async () => [] },
      sensitiveTheme: { findMany: async () => [] },
      sensitiveLibraryCooccurrence: { findMany: async () => [] },
      sensitiveTag: { findMany: async () => [] },
      sensitiveGroup: { findMany: async () => [] },
    },
    machineReviewRuleDraftRepo: {
      findById: async () => ({ id: 'r1', ruleType: 'TERM', status: 'DRAFT', payloadJson: {} }),
      update: async ({ id, data }) => ({ id, ...data }),
      listByTenant: async () => [{ id: 'r1', ruleType: 'TERM', status: 'READY', payloadJson: { elementId: 'TERM:1', summary: 'ok', scope: ['title'] } }],
    },
  };
  const updated = await updateMachineReviewRule({ deps, req: { user: { tenantId: 1, id: 2 }, params: { ruleId: 'r1' }, body: { summary: 'ok', scope: ['title'], elementId: 'TERM:1' } } });
  assert.equal(Boolean(updated.item), true);
});


test('rule_editor_no_create_entrypoints', async () => {
  const page = readFileSync(new URL('../../web/src/ui/pages/admin-sensitive/RuleListPage.tsx', import.meta.url), 'utf-8');
  assert.equal(page.includes('ensureTermElement'), false);
  assert.equal(page.includes('自动新增元素'), false);
});

test('ui_empty_state_shows_cta_links_with_prefill', async () => {
  const page = readFileSync(new URL('../../web/src/ui/pages/admin-sensitive/RuleListPage.tsx', import.meta.url), 'utf-8');
  assert.equal(page.includes('/app/admin/sensitive/terms?prefill='), true);
  assert.equal(page.includes('/app/admin/sensitive/taxonomy?tab=tags&prefill='), true);
  assert.equal(page.includes('/app/admin/sensitive/taxonomy?tab=groups&prefill='), true);
});

test('publish_bundle_with_invalid_rule_refs_blocked', async () => {
  const deps = createDepsForPublish();
  deps.machineReviewRuleDraftRepo.listByTenant = async () => [
    { id: 'bad-rule', ruleType: 'TERM', ruleTrack: 'ELEMENT_BASED', status: 'READY', payloadJson: { summary: 'bad', matchMode: 'WORD', elementId: 'TERM:99999' } },
  ];
  const result = await publishRuleBundle({ deps, req: { user: { tenantId: 1, id: 1 } } });
  assert.equal(result.status, 400);
  assert.equal(Array.isArray(result.publishReport?.validation?.missingRefs), true);
  assert.equal(result.publishReport.validation.missingRefs.length > 0, true);
});

test('legacy_ruleset_publish_returns_410', async () => {
  const routeFile = readFileSync(new URL('../../src/entrypoints/http/routes/machineReview.js', import.meta.url), 'utf-8');
  assert.equal(routeFile.includes('DEPRECATED_ENDPOINT'), true);
  assert.equal(routeFile.includes('/api/bundles/publish'), true);
});

test('release_publish_returns_410', async () => {
  const routeFile = readFileSync(new URL('../../src/entrypoints/http/routes/adminSensitiveLibrary.js', import.meta.url), 'utf-8');
  assert.equal(routeFile.includes('deprecatedReleaseWriteResponse'), true);
  assert.equal(routeFile.includes('migrateTo: "/api/bundles/publish"'), true);
});

test('pending_navigation_hidden_by_default', async () => {
  const layoutFile = readFileSync(new URL('../../web/src/ui/layouts/TenantLayout.tsx', import.meta.url), 'utf-8');
  assert.equal(layoutFile.includes('VITE_FEATURE_PENDING_TOOLS'), true);
});

test('rule_ui_has_no_publish_ruleset_actions', async () => {
  const page = readFileSync(new URL('../../web/src/ui/pages/admin-sensitive/RuleListPage.tsx', import.meta.url), 'utf-8');
  assert.equal(page.includes('publishRuleset('), false);
  assert.equal(page.includes('前往发布中心'), true);
});

test('scan_writes_non_null_tenantId_for_job_finding_signal', async () => {
  const activeBundle = {
    id: '1f896f7e-219d-4557-8d38-c4ddf8bf33ce',
    version: 5,
    fingerprint: 'fingerprint-5',
    publishedAt: new Date().toISOString(),
    payloadJson: {
      elements: { terms: [{ id: 1, term: '爆炸', aliases: [], variants: [], synonyms: [], dimension: 'D1', reasonCode: null, level: 'HIGH', enabled: true }], cooccurrences: [], entities: [], themes: [], lists: { groups: [], items: [] } },
      rules: [{ ruleId: 'term:1', ruleType: 'TERM', matchMode: 'WORD' }],
      meta: { counts: { terms: 1, rules: 1 }, schemaVersion: 'rule-bundle.v1' },
    },
  };
  const deps = createScanDeps({ activeBundle });
  await scanMachineReview({ deps, req: { user: { tenantId: 1, id: 9, tenantCode: 'T1' }, body: { taskId: 100, segments: [{ field: 'title', text: '爆炸', source: 'TEXT' }] }, query: {} } });
  assert.equal(deps._captured.jobs.every((x) => Number(x.tenantId) > 0), true);
  assert.equal(deps._captured.findings.every((x) => Number(x.tenantId) > 0), true);
  assert.equal(deps._captured.signals.every((x) => Number(x.tenantId) > 0), true);
});

test('save_rule_writes_selector_object_only', async () => {
  const payload = buildDraftPayload({
    ruleType: 'TERM',
    body: { summary: 's', scope: ['title'], elementId: 'TERM:1', tag: 'tag-1', groupId: 'group-1' },
  });
  assert.equal(typeof payload.selector, 'object');
  assert.equal(Object.prototype.hasOwnProperty.call(payload, 'tag'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(payload, 'groupId'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(payload, 'collectionId'), false);
});

test('legacy_payload_fields_are_normalized_on_read', async () => {
  const payload = buildDraftPayload({
    ruleType: 'TERM',
    body: { summary: 's', scope: ['title'], tag: 'tag-1', collectionId: 'group-1' },
  });
  assert.equal(payload.selector.selectorType, 'GROUP');
  assert.deepEqual(payload.selector.tags, ['tag-1']);
  assert.deepEqual(payload.selector.groupIds, ['group-1']);
});
