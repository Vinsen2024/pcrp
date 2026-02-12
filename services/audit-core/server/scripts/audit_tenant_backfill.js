#!/usr/bin/env node
import { writeFileSync } from 'node:fs';

async function resolvePrismaClient() {
  const mod = await import('../src/services/prisma.js');
  return mod.prisma;
}

function parseArgs(argv = []) {
  const args = {};
  argv.forEach((arg) => {
    const [k, v] = String(arg).split('=');
    args[k.replace(/^--/, '')] = v == null ? '1' : v;
  });
  return args;
}

async function loadNullCounts(prismaClient) {
  const [jobs, findings, signals] = await Promise.all([
    prismaClient.machineReviewJob.count({ where: { tenantId: null } }),
    prismaClient.machineReviewFinding.count({ where: { tenantId: null } }),
    prismaClient.riskSignal.count({ where: { tenantId: null } }),
  ]);
  return { jobs, findings, signals };
}

async function loadMismatches(prismaClient, limit = 200) {
  const findings = await prismaClient.machineReviewFinding.findMany({
    take: limit,
    include: { job: { select: { id: true, tenantId: true } }, task: { select: { id: true } } },
    orderBy: { id: 'desc' },
  });

  const samples = [];
  for (const row of findings) {
    if (!row?.job) continue;
    if (Number(row.tenantId) !== Number(row.job.tenantId)) {
      samples.push({ recordType: 'FINDING', recordId: row.id, reason: 'FINDING_JOB_TENANT_MISMATCH', tenantId: row.tenantId, expectedTenantId: row.job.tenantId, jobId: row.job.id });
    }
  }
  return samples;
}

export async function runTenantBackfillAudit({ prismaClient, fix = false, quarantine = false, output = null }) {
  const client = prismaClient || await resolvePrismaClient();
  const nulls = await loadNullCounts(client);
  const mismatches = await loadMismatches(client, 500);

  const report = {
    totals: {
      jobs: await client.machineReviewJob.count(),
      findings: await client.machineReviewFinding.count(),
      signals: await client.riskSignal.count(),
    },
    nulls,
    mismatches: { total: mismatches.length },
    samples: mismatches.slice(0, 50),
    fixApplied: 0,
    quarantined: 0,
    dbValidation: {
      tenantNotNull: {
        machineReviewJob: nulls.jobs === 0,
        machineReviewFinding: nulls.findings === 0,
        riskSignal: nulls.signals === 0,
      },
      expectedIndexes: [
        'MachineReviewJob_tenantId_bundleId_taskId_idx',
        'MachineReviewFinding_tenantId_bundleId_jobId_idx',
        'RiskSignal_tenantId_bundleId_recordId_idx',
      ],
    },
  };

  if (fix) {
    for (const item of mismatches) {
      if (item.recordType !== 'FINDING' || !Number.isFinite(Number(item.expectedTenantId))) continue;
      await client.machineReviewFinding.update({ where: { id: Number(item.recordId) }, data: { tenantId: Number(item.expectedTenantId) } });
      report.fixApplied += 1;
    }
  }

  if (quarantine) {
    for (const item of mismatches) {
      await client.machineReviewDataQuarantine.create({
        data: {
          tenantId: Number.isFinite(Number(item.tenantId)) ? Number(item.tenantId) : null,
          recordType: item.recordType,
          recordId: Number(item.recordId),
          reason: item.reason,
          payloadJson: item,
        },
      });
      report.quarantined += 1;
    }
  }

  if (output) writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`, 'utf-8');
  return report;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const report = await runTenantBackfillAudit({
    fix: String(args.fix || '0') === '1',
    quarantine: String(args.quarantine || '0') === '1',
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
