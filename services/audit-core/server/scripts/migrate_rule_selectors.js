#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
import { normalizeRuleDraftSelector } from '../../src/application/use-cases/machineReview/selectorNormalization.js';

async function resolvePrismaClient() {
  const mod = await import('../src/services/prisma.js');
  return mod.prisma;
}

function parseArgs(argv = []) {
  const args = {};
  argv.forEach((arg) => {
    const [k, v] = String(arg).split('=');
    const key = k.replace(/^--/, '');
    args[key] = v == null ? '1' : v;
  });
  return args;
}

export async function runSelectorMigration({ prismaClient, tenantId = null, dryRun = true, apply = false, limit = null, force = false, output = null }) {
  const client = prismaClient || await resolvePrismaClient();
  const where = {
    ...(Number.isFinite(Number(tenantId)) && Number(tenantId) > 0 ? { tenantId: Number(tenantId) } : {}),
  };

  const drafts = await client.machineReviewRuleDraft.findMany({
    where,
    take: Number.isFinite(Number(limit)) && Number(limit) > 0 ? Number(limit) : undefined,
    orderBy: [{ tenantId: 'asc' }, { updatedAt: 'desc' }],
    select: { tenantId: true, id: true, ruleType: true, payloadJson: true },
  });

  const report = {
    mode: apply ? 'apply' : 'dry-run',
    totals: { scanned: drafts.length, migrated: 0, unchanged: 0, failed: 0, needsManualFix: 0 },
    migrated: [],
    needsManualFix: [],
    failed: [],
  };

  for (const draft of drafts) {
    try {
      const normalized = normalizeRuleDraftSelector(draft.payloadJson || {}, draft.ruleType || 'TERM');
      const before = JSON.stringify(draft.payloadJson || {});
      const after = JSON.stringify(normalized.normalizedPayload || {});
      const changed = before !== after;

      if (normalized.needsManualFix) {
        report.totals.needsManualFix += 1;
        report.needsManualFix.push({ tenantId: draft.tenantId, ruleId: draft.id, problems: normalized.problems, changes: normalized.changes });
        if (!force) continue;
      }

      if (!changed) {
        report.totals.unchanged += 1;
        continue;
      }

      if (apply && !dryRun) {
        await client.$transaction(async (tx) => {
          await tx.machineReviewRuleDraft.update({
            where: { tenantId_id: { tenantId: draft.tenantId, id: draft.id } },
            data: { payloadJson: normalized.normalizedPayload },
          });
          await tx.ruleSelectorMigrationLog.create({
            data: {
              tenantId: draft.tenantId,
              ruleId: draft.id,
              migrationLabel: 'selector-unification-v1',
              dryRun: false,
              changesJson: normalized.changes,
              problemsJson: normalized.problems,
            },
          });
        });
      }

      report.totals.migrated += 1;
      report.migrated.push({ tenantId: draft.tenantId, ruleId: draft.id, changes: normalized.changes, problems: normalized.problems });
    } catch (error) {
      report.totals.failed += 1;
      report.failed.push({ tenantId: draft.tenantId, ruleId: draft.id, error: String(error?.message || error) });
    }
  }

  if (output) writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`, 'utf-8');
  return report;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const apply = String(args.apply || '0') === '1';
  const dryRun = String(args.dryRun || (apply ? '0' : '1')) === '1';
  const report = await runSelectorMigration({
    tenantId: args.tenantId ? Number(args.tenantId) : null,
    dryRun,
    apply,
    force: String(args.force || '0') === '1',
    limit: args.limit ? Number(args.limit) : null,
    output: args.output || null,
  });
  console.log(JSON.stringify(report, null, 2));
  const client = await resolvePrismaClient();
  await client.$disconnect();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(async (error) => {
    console.error(error);
    const client = await resolvePrismaClient();
    await client.$disconnect();
    process.exit(1);
  });
}
