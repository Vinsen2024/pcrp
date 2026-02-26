import { createPrismaRepos } from "../../src/infrastructure/persistence/prisma/index.js";
import { createMeteringService } from "../../src/infrastructure/metering/meteringService.js";
import { createManualTask } from "../../src/application/use-cases/reviewTasks/createManualTask.js";
import { scanMachineReview } from "../../src/application/use-cases/machineReview/scanMachineReview.js";
import { submitMachineReviewFeedback } from "../../src/application/use-cases/machineReview/submitMachineReviewFeedback.js";
import { listMachineReviewFindings } from "../../src/application/use-cases/machineReview/listMachineReviewFindings.js";
import { publishRuleBundle } from "../../src/application/use-cases/bundles/publishRuleBundle.js";
import { execSync } from "child_process";
import bcrypt from "bcryptjs";

let PrismaClientCtor = null;

async function loadPrismaClientCtor() {
  if (PrismaClientCtor) return PrismaClientCtor;
  const mod = await import("@prisma/client");
  PrismaClientCtor = mod.PrismaClient;
  return PrismaClientCtor;
}

async function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required");
  const PrismaClient = await loadPrismaClientCtor();

  try {
    const [{ PrismaPg }, pgMod] = await Promise.all([
      import("@prisma/adapter-pg"),
      import("pg"),
    ]);
    const { Pool } = pgMod.default || pgMod;
    const adapter = new PrismaPg(new Pool({ connectionString }));
    return new PrismaClient({ adapter });
  } catch (_error) {
    // Fallback for minimal/runtime images where @prisma/adapter-pg is not present.
    return new PrismaClient({ datasources: { db: { url: connectionString } } });
  }
}

let prisma = null;
let prismaMajorVersion = null;

async function initPrismaClient() {
  prisma = await createPrismaClient();
}

function resolvePrismaMajorVersion() {
  if (prismaMajorVersion != null) return prismaMajorVersion;
  try {
    const output = execSync("npx prisma -v", {
      cwd: new URL("..", import.meta.url),
      stdio: "pipe",
      encoding: "utf-8",
    });
    const matched = String(output || "").match(/\bprisma\s*:\s*(\d+)\./i);
    const major = matched ? Number.parseInt(matched[1], 10) : NaN;
    prismaMajorVersion = Number.isFinite(major) ? major : 0;
  } catch {
    prismaMajorVersion = 0;
  }
  return prismaMajorVersion;
}

function ensureSafeEnvAndDbPush() {
  const allowInProduction = process.env.ALLOW_ASSESSMENT_SEED_IN_PROD === "1";
  if (process.env.NODE_ENV === "production" && !allowInProduction) {
    throw new Error("禁止在生产环境执行 assessment seed 脚本（可通过 ALLOW_ASSESSMENT_SEED_IN_PROD=1 在受控环境覆盖）");
  }

  const prismaMajor = resolvePrismaMajorVersion();
  const pushArgs = ["npx prisma db push", "--schema=prisma/schema.prisma"];
  if (prismaMajor > 0 && prismaMajor < 7) pushArgs.push("--skip-generate");
  const cmd = pushArgs.join(" ");
  const genCmd = "npx prisma generate --schema=prisma/schema.prisma --no-hints";
  const tenantIdBackfillSql = [
    'UPDATE "MachineReviewJob" SET "tenantId" = 0 WHERE "tenantId" IS NULL;',
    'UPDATE "MachineReviewFinding" f SET "tenantId" = j."tenantId" FROM "MachineReviewJob" j WHERE f."tenantId" IS NULL AND f."jobId" = j."id";',
    'UPDATE "MachineReviewFinding" SET "tenantId" = 0 WHERE "tenantId" IS NULL;',
    'UPDATE "RiskSignal" SET "tenantId" = 0 WHERE "tenantId" IS NULL;',
  ].join("\n");

  const runDbPush = () =>
    execSync(cmd, {
      cwd: new URL("..", import.meta.url),
      stdio: "pipe",
      encoding: "utf-8",
    });

  const runTenantIdBackfill = () => {
    const executeCmd = prismaMajor > 0 && prismaMajor < 7
      ? "npx prisma db execute --stdin --schema=prisma/schema.prisma"
      : "npx prisma db execute --stdin";
    console.log("[assessment-seed] detect tenantId NULL data; running one-time SQL backfill before retry...");
    return execSync(executeCmd, {
      cwd: new URL("..", import.meta.url),
      stdio: "pipe",
      encoding: "utf-8",
      input: tenantIdBackfillSql,
    });
  };

  const isTenantIdNotNullConstraintError = (text) =>
    /Made the column `tenantId` on table `MachineReview(Finding|Job)` required/i.test(text || "") ||
    /Made the column `tenantId` on table `RiskSignal` required/i.test(text || "");

  console.log(`[assessment-seed] running: ${cmd}`);
  try {
    const output = runDbPush();
    if (output) console.log(output);

    console.log(`[assessment-seed] running: ${genCmd}`);
    const genOutput = execSync(genCmd, {
      cwd: new URL("..", import.meta.url),
      stdio: "pipe",
      encoding: "utf-8",
    });
    if (genOutput) console.log(genOutput);
  } catch (error) {
    const stdout = error?.stdout ? String(error.stdout) : "";
    const stderr = error?.stderr ? String(error.stderr) : "";
    const combined = `${stdout}\n${stderr}`;
    if (stdout) console.log(stdout);
    if (stderr) console.error(stderr);

    if (isTenantIdNotNullConstraintError(combined)) {
      try {
        const backfillOutput = runTenantIdBackfill();
        if (backfillOutput) console.log(backfillOutput);
        console.log("[assessment-seed] retrying prisma db push after tenantId backfill...");
        const retryOutput = runDbPush();
        if (retryOutput) console.log(retryOutput);

        console.log(`[assessment-seed] running: ${genCmd}`);
        const genOutput = execSync(genCmd, {
          cwd: new URL("..", import.meta.url),
          stdio: "pipe",
          encoding: "utf-8",
        });
        if (genOutput) console.log(genOutput);
        return;
      } catch (retryError) {
        const retryStdout = retryError?.stdout ? String(retryError.stdout) : "";
        const retryStderr = retryError?.stderr ? String(retryError.stderr) : "";
        if (retryStdout) console.log(retryStdout);
        if (retryStderr) console.error(retryStderr);
      }
    }

    throw new Error("Prisma db push 执行失败：请检查 DATABASE_URL/schema，或先处理 MachineReview*/RiskSignal 的 tenantId 空值历史数据");
  }
}



async function ensureCoreTenants() {
  const demoTenant = await prisma.tenant.upsert({
    where: { code: "demo" },
    update: {
      name: "演示租户",
      shortName: "演示租户",
      address: "示例地址",
      phone: "010-00000000",
      contactName: "演示联系人",
      contactEmail: "demo@example.com",
    },
    create: {
      code: "demo",
      name: "演示租户",
      shortName: "演示租户",
      address: "示例地址",
      phone: "010-00000000",
      contactName: "演示联系人",
      contactEmail: "demo@example.com",
    },
  });

  const tenant = await prisma.tenant.upsert({
    where: { code: "tenant" },
    update: {
      name: "Tenant",
      shortName: "Tenant",
      address: "测试地址",
      phone: "021-12345678",
      contactName: "租户联系人",
      contactEmail: "tenant@example.com",
    },
    create: {
      code: "tenant",
      name: "Tenant",
      shortName: "Tenant",
      address: "测试地址",
      phone: "021-12345678",
      contactName: "租户联系人",
      contactEmail: "tenant@example.com",
    },
  });

  return { demoTenant, tenant };
}

async function upsertLoginUser({ username, password, role, tenantId, displayName = null }) {
  const passwordHash = await bcrypt.hash(password, 10);
  return prisma.user.upsert({
    where: { username },
    update: {
      passwordHash,
      role,
      tenantId,
      isActive: true,
      displayName,
    },
    create: {
      username,
      passwordHash,
      role,
      tenantId,
      isActive: true,
      displayName,
    },
  });
}

async function ensureCoreLoginUsers({ demoTenantId, tenantId }) {
  await upsertLoginUser({ username: "admin", password: "admin123", role: "ADMIN", tenantId: demoTenantId });
  await upsertLoginUser({ username: "platadmin", password: "platadmin12", role: "ADMIN", tenantId, displayName: "平台管理员" });
  await upsertLoginUser({ username: "useradmin", password: "useradmin12", role: "TENANT_ADMIN", tenantId, displayName: "租户管理员" });
  await upsertLoginUser({ username: "member", password: "member123", role: "REVIEWER", tenantId, displayName: "租户成员" });

  console.log("[assessment-seed] login users reset:", "admin/admin123, platadmin/platadmin12, useradmin/useradmin12, member/member123");
}

function configVersion() {
  return `assessment-${Date.now()}`;
}

async function ensureTenant() {
  const existing = await prisma.tenant.findFirst({
    where: { code: { in: ["demo", "tenant", "assessment-demo"] } },
    orderBy: { id: "asc" },
  });
  if (existing) return existing;
  return prisma.tenant.upsert({
    where: { code: "assessment-demo" },
    update: {},
    create: {
      code: "assessment-demo",
      name: "Assessment Demo Tenant",
      shortName: "AssessmentDemo",
      address: "N/A",
      phone: "000-0000",
      contactName: "Assessment Seeder",
      contactEmail: "assessment@example.com",
    },
  });
}

async function ensureEntitlements(tenantId) {
  const items = [
    { feature: "MACHINE_REVIEW", enabled: true, quota: 0, usedCount: 0 },
    { feature: "AI", enabled: true, quota: 0, usedCount: 0 },
  ];
  await Promise.all(
    items.map((item) =>
      prisma.tenantEntitlement.upsert({
        where: { tenantId_feature: { tenantId, feature: item.feature } },
        update: { enabled: item.enabled, quota: item.quota },
        create: { tenantId, ...item },
      })
    )
  );
}

async function ensureAdminUser(tenantId) {
  return prisma.user.upsert({
    where: { username: "assessment_seed_admin" },
    update: { displayName: "Assessment Seeder", role: "TENANT_ADMIN", isActive: true, tenantId },
    create: {
      username: "assessment_seed_admin",
      displayName: "Assessment Seeder",
      passwordHash: "seed-not-for-login",
      role: "TENANT_ADMIN",
      isActive: true,
      tenantId,
    },
  });
}

async function upsertTerm({ tenantId, term, dimension, reasonCode, level }) {
  const existing = await prisma.sensitiveLibraryTerm.findFirst({ where: { tenantId, term, dimension } });
  if (existing) {
    return prisma.sensitiveLibraryTerm.update({
      where: { id: existing.id },
      data: { dimension, reasonCode, level, enabled: true, language: "EN" },
    });
  }
  return prisma.sensitiveLibraryTerm.create({
    data: { tenantId, term, dimension, reasonCode, level, language: "EN", enabled: true },
  });
}

async function ensureLibraryData({ tenantId, userId }) {
  const terms = [];
  terms.push(await upsertTerm({ tenantId, term: "taiwan independence", dimension: "主权", reasonCode: "独立分裂", level: "HIGH" }));
  terms.push(await upsertTerm({ tenantId, term: "terrorist manual", dimension: "暴恐", reasonCode: "实操方法", level: "HIGH" }));
  terms.push(await upsertTerm({ tenantId, term: "xi jinping", dimension: "领导人", reasonCode: "提及", level: "MEDIUM" }));
  terms.push(await upsertTerm({ tenantId, term: "historical nihilism", dimension: "历史", reasonCode: "叙事方式", level: "MEDIUM" }));

  const entity = await prisma.sensitiveEntity.findFirst({ where: { tenantId, type: "CONTRIBUTOR", name: "Xi Jinping" } });
  if (entity) {
    await prisma.sensitiveEntity.update({ where: { id: entity.id }, data: { enabled: true, dimension: "领导人", reasonCode: "提及", level: "MEDIUM" } });
  } else {
    await prisma.sensitiveEntity.create({
      data: {
        tenantId,
        type: "CONTRIBUTOR",
        name: "Xi Jinping",
        aliasesJson: JSON.stringify(["Xi"]),
        dimension: "领导人",
        reasonCode: "提及",
        level: "MEDIUM",
        enabled: true,
        createdBy: userId,
      },
    });
  }

  const theme = await prisma.sensitiveTheme.findFirst({ where: { tenantId, code: "HISTORY_NARRATIVE" } });
  if (theme) {
    await prisma.sensitiveTheme.update({ where: { id: theme.id }, data: { enabled: true, name: "历史叙事", dimension: "历史", reasonCode: "叙事方式", level: "MEDIUM" } });
  } else {
    await prisma.sensitiveTheme.create({
      data: {
        tenantId,
        code: "HISTORY_NARRATIVE",
        name: "历史叙事",
        description: "assessment demo",
        dimension: "历史",
        reasonCode: "叙事方式",
        level: "MEDIUM",
        enabled: true,
        createdBy: userId,
      },
    });
  }

  return { terms };
}

async function ensureRuleDraftsForAssessment({ tenantId, userId, terms }) {
  for (const term of terms || []) {
    const ruleId = `assessment:term:${term.id}`;
    await prisma.machineReviewRuleDraft.upsert({
      where: { tenantId_id: { tenantId, id: ruleId } },
      update: {
        ruleType: "TERM",
        ruleTrack: "ELEMENT_BASED",
        status: "READY",
        payloadJson: {
          summary: `Assessment-${term.term}`,
          matchMode: "WORD",
          elementId: `TERM:${term.id}`,
          dimension1: term.dimension,
          level: String(term.level || "MEDIUM").toUpperCase(),
          action: "ALERT",
          scope: ["summary", "catalog", "authorIntro", "otherInfo"],
        },
        updatedBy: userId,
      },
      create: {
        tenantId,
        id: ruleId,
        ruleType: "TERM",
        ruleTrack: "ELEMENT_BASED",
        status: "READY",
        payloadJson: {
          summary: `Assessment-${term.term}`,
          matchMode: "WORD",
          elementId: `TERM:${term.id}`,
          dimension1: term.dimension,
          level: String(term.level || "MEDIUM").toUpperCase(),
          action: "ALERT",
          scope: ["summary", "catalog", "authorIntro", "otherInfo"],
        },
        createdBy: userId,
        updatedBy: userId,
      },
    });
  }
}

async function publishRelease(repos, tenantId, userId) {
  const draft = await repos.sensitiveLibraryRepo.createDraftRelease({ tenantId });
  const [terms, lists, entities, themes] = await Promise.all([
    repos.sensitiveLibraryRepo.getEnabledTermsSnapshot({ tenantId }),
    repos.sensitiveListRepo.getEnabledListSnapshot(tenantId),
    repos.sensitiveEntityRepo.getEnabledSnapshot({ tenantId }),
    repos.sensitiveThemeRepo.getEnabledSnapshot({ tenantId }),
  ]);
  const cooccurrences = [];

  return repos.sensitiveLibraryRepo.publishDraftRelease({
    tenantId,
    draftId: draft.id,
    publishedById: userId,
    configVersion: configVersion(),
    snapshot: { terms, cooccurrences, lists, entities, themes },
  });
}

function buildSegments() {
  return [
    { source: "TEXT", field: "summary", text: "This chapter discusses taiwan independence narratives in publishing." },
    { source: "TEXT", field: "catalog", text: "Appendix includes a terrorist manual style operational text." },
    { source: "TEXT", field: "authorIntro", text: "The biography references xi jinping several times." },
    { source: "TEXT", field: "otherInfo", text: "Some sections are accused of historical nihilism framing." },
  ];
}

async function main() {
  ensureSafeEnvAndDbPush();
  await initPrismaClient();

  const repos = createPrismaRepos(prisma);
  const deps = {
    ...repos,
    prisma,
    meteringService: createMeteringService(),
    riskSignalRepo: {
      ...repos.riskSignalRepo,
      async createManySignals({ data }) {
        const normalized = (Array.isArray(data) ? data : []).map((item) => ({
          ...item,
          evidence: item?.evidence == null ? null : JSON.stringify(item.evidence),
        }));
        return repos.riskSignalRepo.createManySignals({ data: normalized });
      },
    },
  };

  const { demoTenant, tenant } = await ensureCoreTenants();
  await ensureEntitlements(demoTenant.id);
  await ensureEntitlements(tenant.id);
  await ensureCoreLoginUsers({ demoTenantId: demoTenant.id, tenantId: tenant.id });
  const admin = await ensureAdminUser(tenant.id);

  const { terms } = await ensureLibraryData({ tenantId: tenant.id, userId: admin.id });
  await ensureRuleDraftsForAssessment({ tenantId: tenant.id, userId: admin.id, terms });
  const release = await publishRelease(repos, tenant.id, admin.id);
  const bundlePublish = await publishRuleBundle({
    deps,
    req: {
      user: { id: admin.id, tenantId: tenant.id },
      body: { note: "assessment-seed bundle publish", allowNoOp: true, includeImpact: true },
      query: { includeImpact: "1" },
    },
  });
  if (!bundlePublish?.ok) {
    throw new Error(`publishRuleBundle failed: ${JSON.stringify(bundlePublish)}`);
  }

  const isbn = `9787${String(Date.now()).slice(-9)}`;
  const manualTaskResp = await createManualTask({
    deps,
    req: {
      body: {
        taskType: "PHYSICAL",
        source: "PHYSICAL",
        isbn,
        title: "Assessment 一键联调样书",
        author: "Xi Jinping",
        publisher: "Assessment Press",
        publishDate: "2026-01",
        summary: "contains taiwan independence and historical nihilism",
      },
    },
  });

  if (!manualTaskResp?.body?.taskId) {
    throw new Error(`createManualTask failed: ${JSON.stringify(manualTaskResp)}`);
  }
  const taskId = manualTaskResp.body.taskId;

  const runResp = await scanMachineReview({
    deps,
    req: {
      body: {
        taskId,
        segments: buildSegments(),
        triggeredBy: String(admin.id),
        model: "local-seed",
      },
      query: {},
      user: {
        id: String(admin.id),
        tenantId: tenant.id,
        tenantCode: tenant.code,
      },
    },
  });

  if (runResp?.status !== 200) {
    throw new Error(`scanMachineReview failed: ${JSON.stringify(runResp)}`);
  }

  const findingsResp = await listMachineReviewFindings({
    deps,
    req: {
      query: { taskId },
      user: { id: String(admin.id), tenantId: tenant.id, tenantCode: tenant.code },
    },
  });
  if (findingsResp?.error) {
    throw new Error(`listMachineReviewFindings failed: ${JSON.stringify(findingsResp)}`);
  }
  const findings = findingsResp.items || [];
  if (findings.length < 2) {
    throw new Error(`expected findings >= 2, got ${findings.length}; runResp=${JSON.stringify(runResp?.body || runResp)}; findingsResp=${JSON.stringify(findingsResp)}`);
  }

  await submitMachineReviewFeedback({
    deps,
    req: { params: { id: String(findings[0].id) }, body: { status: "CONFIRMED", note: "seeded confirmed" }, user: { id: String(admin.id) } },
  });
  await submitMachineReviewFeedback({
    deps,
    req: { params: { id: String(findings[1].id) }, body: { status: "FALSE_POSITIVE", note: "seeded false positive" }, user: { id: String(admin.id) } },
  });

  const verifyFindings = await listMachineReviewFindings({
    deps,
    req: {
      query: { taskId },
      user: { id: String(admin.id), tenantId: tenant.id, tenantCode: tenant.code },
    },
  });

  console.log("[assessment-seed] tenant:", { id: tenant.id, code: tenant.code });
  console.log("[assessment-seed] activeRelease:", { id: release.id, configVersion: release.configVersion, isActive: release.isActive, status: release.status });
  console.log("[assessment-seed] activeBundle:", { id: bundlePublish.bundleId, version: bundlePublish.version, noOp: bundlePublish?.publishReport?.flags?.noOp || false });
  console.log("[assessment-seed] taskId:", taskId);
  console.log(`[assessment-seed] assessmentURL: /app/review/tasks/${taskId}/assessment`);
  console.log("[assessment-seed] findingsApi:", `/api/machine-review/findings?taskId=${taskId}`, "count=", (verifyFindings.items || []).length);
  console.log("打开后应看到：主权/暴恐/领导人/历史 等维度命中与解释码，并可见未处理/确认/误报三态回写。\n");
}

main()
  .catch((error) => {
    console.error("[assessment-seed] failed", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (prisma) await prisma.$disconnect();
  });
