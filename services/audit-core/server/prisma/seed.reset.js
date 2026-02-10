import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";

function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required");
  const { Pool } = pg;
  const adapter = new PrismaPg(new Pool({ connectionString }));
  return new PrismaClient({ adapter });
}

const prisma = createPrismaClient();

async function main() {
  const tenant = await prisma.tenant.upsert({
    where: { code: "demo" },
    update: { name: "演示租户" },
    create: { code: "demo", name: "演示租户" },
  });

  const defaultEntitlements = [
    { feature: "AI", enabled: true, quota: 0, usedCount: 0 },
    { feature: "VECTOR_FILTER", enabled: true, quota: 0, usedCount: 0 },
    { feature: "PLATFORM_MASTER_DATA", enabled: true, quota: 0, usedCount: 0 },
    { feature: "DASHBOARD", enabled: true, quota: 0, usedCount: 0 },
    { feature: "MACHINE_REVIEW", enabled: true, quota: 20, usedCount: 0 },
    { feature: "PLATFORM_MACHINE_REVIEW", enabled: true, quota: 0, usedCount: 0 },
  ];

  await Promise.all(
    defaultEntitlements.map((item) =>
      prisma.tenantEntitlement.upsert({
        where: { tenantId_feature: { tenantId: tenant.id, feature: item.feature } },
        update: {
          enabled: item.enabled,
          quota: item.quota,
          usedCount: item.usedCount,
        },
        create: { tenantId: tenant.id, ...item },
      })
    )
  );
  await prisma.$transaction([
    prisma.reviewAttachment.deleteMany(),
    prisma.uploadSession.deleteMany(),
    prisma.machineReviewFeedback.deleteMany(),
    prisma.machineReviewFinding.deleteMany(),
    prisma.machineReviewJob.deleteMany(),
    prisma.riskSignal.deleteMany(),
    prisma.reviewDecision.deleteMany(),
    prisma.reviewRecord.deleteMany(),
    prisma.reviewTask.deleteMany(),
    prisma.orderItem.deleteMany(),
    prisma.order.deleteMany(),
    prisma.platformBookPending.deleteMany(),
    prisma.platformBook.deleteMany(),
    prisma.platformBookField.deleteMany(),
    prisma.platformDataUsage.deleteMany(),
    prisma.usageLog.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.aiConfig.deleteMany(),
    prisma.machineReviewConfig.deleteMany(),
    prisma.sensitiveTerm.deleteMany(),
    prisma.dictItem.deleteMany(),
    prisma.book.deleteMany(),
  ]);

  await prisma.dictItem.createMany({
    data: [
      { dictType: "human_result", code: "WHITE_0", name: "白0", sort: 1 },
      { dictType: "human_result", code: "YELLOW_1", name: "黄1", sort: 2 },
      { dictType: "human_result", code: "GRAY_2", name: "灰2", sort: 3 },
      { dictType: "human_result", code: "BLACK_4", name: "黑4", sort: 4 },
      { dictType: "pass_type", code: "ONCE", name: "单次通过", sort: 1 },
      { dictType: "pass_type", code: "PERMANENT", name: "永久通过", sort: 2 },
      { dictType: "sensitive_reason", code: "POLITICS", name: "政治敏感", sort: 1 },
      { dictType: "sensitive_reason", code: "RELIGION", name: "宗教敏感", sort: 2 },
      { dictType: "sensitive_reason", code: "OTHER", name: "其他", sort: 99 }
    ]
  });

  await prisma.aiConfig.createMany({
    data: [
      {
        apiUrl: "https://api.example.com/v1/chat/completions",
        apiKey: "sk-demo",
        model: "gpt-4o-mini",
        prompt: "你是审读系统的AI助手，请基于图书信息、风险点与历史记录，给出风险概要、可能问题与建议处置。",
        temperature: 0.2,
        maxTokens: 512
      }
    ]
  });

  await prisma.machineReviewConfig.createMany({
    data: [{ enabled: true, autoRun: true, quota: 20, usedCount: 0 }]
  });

  await prisma.book.createMany({
    data: [
      { isbn: "9787111122334", title: "示例图书A", author: "作者A", publisher: "出版社A", publishDate: "2024-01", binding: "精装", coverUrl: "https://placehold.co/160x220/png?text=Cover+A" },
      { isbn: "9787111456789", title: "示例图书B", author: "作者B", publisher: "出版社B", publishDate: "2023-11", binding: "平装", coverUrl: "https://placehold.co/160x220/png?text=Cover+B" },
      { isbn: "9787300000001", title: "示例图书C", author: "作者C", publisher: "出版社C", publishDate: "2022-05", binding: "平装", coverUrl: "https://placehold.co/160x220/png?text=Cover+C" },
      { isbn: "9787000000002", title: "示例图书D", author: "作者D", publisher: "出版社D", publishDate: "2024-03", binding: "精装", coverUrl: "https://placehold.co/160x220/png?text=Cover+D" },
      { isbn: "9787000000003", title: "示例图书E", author: "作者E", publisher: "出版社E", publishDate: "2023-07", binding: "平装", coverUrl: "https://placehold.co/160x220/png?text=Cover+E" }
    ]
  });

  await prisma.platformBookField.createMany({
    data: [
      { key: "title", label: "书名", dataType: "text", sort: 1 },
      { key: "author", label: "作者/编者", dataType: "text", sort: 2 },
      { key: "publisher", label: "出版社", dataType: "text", sort: 3 },
      { key: "publishDate", label: "出版时间", dataType: "text", sort: 4 },
      { key: "binding", label: "装帧", dataType: "text", sort: 5 },
      { key: "language", label: "语种", dataType: "text", sort: 6 },
      { key: "dimension", label: "分类", dataType: "text", sort: 7 },
      { key: "series", label: "丛书", dataType: "text", sort: 8 },
      { key: "edition", label: "版次", dataType: "text", sort: 9 }
    ]
  });

  await prisma.platformBook.createMany({
    data: [
      {
        isbn: "9787111122334",
        data: {
          title: "示例图书A（平台主库）",
          author: "作者A",
          publisher: "出版社A",
          publishDate: "2024-01",
          binding: "精装",
          language: "中文",
          dimension: "进口图书",
          series: "示例丛书",
          edition: "第2版"
        }
      },
      {
        isbn: "9787000000002",
        data: {
          title: "示例图书D（平台主库）",
          author: "作者D",
          publisher: "出版社D",
          publishDate: "2024-03",
          binding: "精装",
          language: "中文",
          dimension: "科技图书",
          series: "测试丛书",
          edition: "第1版"
        }
      }
    ]
  });

  const order1 = await prisma.order.create({
    data: {
      source: "RBS",
      orderNo: "RBS-2026-0001",
      items: { create: [{ isbn: "9787111122334", qty: 2 }, { isbn: "9787111456789", qty: 1 }] }
    },
    include: { items: true }
  });

  const order2 = await prisma.order.create({
    data: {
      source: "ERP",
      orderNo: "ERP-2026-0009",
      items: { create: [{ isbn: "9787300000001", qty: 1 }] }
    },
    include: { items: true }
  });

  await prisma.reviewTask.createMany({
    data: [
      {
        taskType: "ORDER",
        source: "RBS",
        status: "PENDING",
        isbn: "9787111122334",
        machineResult: "YELLOW_1",
        orderItemId: order1.items[0].id
      },
      {
        taskType: "ORDER",
        source: "RBS",
        status: "PENDING",
        isbn: "9787111456789",
        machineResult: "WHITE_0",
        orderItemId: order1.items[1].id
      },
      {
        taskType: "ORDER",
        source: "ERP",
        status: "PENDING",
        isbn: "9787300000001",
        machineResult: "GRAY_2",
        orderItemId: order2.items[0].id
      }
    ]
  });

  const doneTask = await prisma.reviewTask.create({
    data: {
      taskType: "ORDER",
      source: "RBS",
      status: "DONE",
      isbn: "9787111122334",
      machineResult: "YELLOW_1"
    }
  });

  await prisma.reviewRecord.create({
    data: {
      taskId: doneTask.id,
      isbn: doneTask.isbn,
      machineResult: "YELLOW_1",
      humanResult: "BLACK_4",
      sensitiveReason: "POLITICS",
      sensitiveTerms: [{ term: "敏感词1", context: "上下文示例A" }, { term: "敏感词2", context: "上下文示例B" }],
      sensitiveEntities: [{ type: "作者", value: "作者A" }, { type: "出版社", value: "出版社A" }],
      handleActions: { redact: [{ page: 13, text: "xxx", note: "" }], tear: [14, 15], stamp: true, other: { text: "" } },
      passType: "ONCE",
      remark: "测试数据：发现问题页需处理",
      reviewer: "审读员A"
    }
  });

  await prisma.reviewDecision.create({
    data: {
      isbn: doneTask.isbn,
      decision: "PASS_AFTER_HANDLE",
      passType: "ONCE",
      actions: { redact: [{ page: 13, text: "xxx" }], tear: [14, 15], stamp: true },
      remark: "测试数据：处置后通过",
      reviewer: "审读员A"
    }
  });

  await prisma.riskSignal.createMany({
    data: [
      {
        isbn: doneTask.isbn,
        dimension: "SENSITIVE_TERM",
        evidence: { term: "敏感词1", context: "上下文示例A" },
        source: "human",
        severity: "high"
      },
      {
        isbn: doneTask.isbn,
        dimension: "SENSITIVE_TERM",
        evidence: { term: "敏感词2", context: "上下文示例B" },
        source: "human",
        severity: "medium"
      },
      {
        isbn: doneTask.isbn,
        dimension: "SENSITIVE_ENTITY",
        evidence: { type: "作者", value: "作者A" },
        source: "human"
      },
      {
        isbn: doneTask.isbn,
        dimension: "AI_SEMANTIC",
        evidence: { text: "AI提示：该书涉及政治敏感话题，建议进行删改与加盖审核章后放行。", model: "gpt-4o-mini" },
        source: "ai"
      }
    ]
  });

  const physicalTask = await prisma.reviewTask.create({
    data: { taskType: "PHYSICAL", source: "PHYSICAL", status: "DONE", isbn: "9787111456789" }
  });
  await prisma.reviewRecord.create({
    data: {
      taskId: physicalTask.id,
      isbn: physicalTask.isbn,
      machineResult: null,
      humanResult: "YELLOW_1",
      sensitiveReason: null,
      sensitiveTerms: [],
      sensitiveEntities: [],
      sensitiveTopics: [],
      handleActions: {},
      passType: "ONCE",
      remark: "实物抽检记录",
      reviewer: "审读员B"
    }
  });

  const sampleTaskWithMachine = await prisma.reviewTask.create({
    data: {
      taskType: "ORDER",
      source: "ERP",
      status: "PENDING",
      isbn: "9787000000002",
      machineResult: "YELLOW_1",
      usePlatformData: true
    }
  });

  const sampleTaskNoMachine = await prisma.reviewTask.create({
    data: {
      taskType: "ORDER",
      source: "RBS",
      status: "PENDING",
      isbn: "9787000000003",
      machineResult: null,
      usePlatformData: false
    }
  });

  const sampleJob = await prisma.machineReviewJob.create({
    data: {
      taskId: sampleTaskWithMachine.id,
      status: "DONE",
      triggeredBy: "seed",
      ruleVersion: "v1",
      model: "rule-based",
      summary: { totalHits: 2, categories: { 政治: 1, 宗教: 1 } },
      startedAt: new Date(),
      finishedAt: new Date()
    }
  });

  await prisma.machineReviewFinding.createMany({
    data: [
      {
        jobId: sampleJob.id,
        taskId: sampleTaskWithMachine.id,
        source: "TEXT",
        dimension: "政治",
        term: "敏感词A",
        variant: null,
        context: "……涉及敏感词A的上下文示例……",
        chapter: "第一章",
        page: "12",
        paragraph: "3",
        offsetStart: 120,
        offsetEnd: 126
      },
      {
        jobId: sampleJob.id,
        taskId: sampleTaskWithMachine.id,
        source: "TEXT",
        dimension: "宗教",
        term: "敏感词B",
        variant: "敏感词B",
        context: "……涉及敏感词B的上下文示例……",
        chapter: "第二章",
        page: "45",
        paragraph: "1",
        offsetStart: 300,
        offsetEnd: 306
      }
    ]
  });

  await prisma.riskSignal.create({
    data: {
      isbn: sampleTaskWithMachine.isbn,
      dimension: "AI_SEMANTIC",
      evidence: { text: "AI提示：该书在政治与宗教类敏感项上有命中，建议关注对应章节。" },
      source: "ai",
      severity: "medium"
    }
  });

  const sampleSessionA = randomUUID();
  const sampleSessionB = randomUUID();
  const expireAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  await prisma.uploadSession.createMany({
    data: [
      { id: sampleSessionA, expireAt, boundTaskId: sampleTaskWithMachine.id, createdBy: "seed" },
      { id: sampleSessionB, expireAt, boundTaskId: sampleTaskNoMachine.id, createdBy: "seed" }
    ]
  });

  await prisma.reviewAttachment.createMany({
    data: [
      {
        uploadSessionId: sampleSessionA,
        cosKey: "seed/evidence-1.png",
        url: "https://placehold.co/300x200/png?text=Evidence+1",
        mime: "image/png",
        size: 12345
      },
      {
        uploadSessionId: sampleSessionA,
        cosKey: "seed/evidence-2.png",
        url: "https://placehold.co/300x200/png?text=Evidence+2",
        mime: "image/png",
        size: 12345
      },
      {
        uploadSessionId: sampleSessionB,
        cosKey: "seed/evidence-3.png",
        url: "https://placehold.co/300x200/png?text=Evidence+3",
        mime: "image/png",
        size: 12345
      },
      {
        uploadSessionId: sampleSessionB,
        cosKey: "seed/evidence-4.png",
        url: "https://placehold.co/300x200/png?text=Evidence+4",
        mime: "image/png",
        size: 12345
      }
    ]
  });

  const adminUsername = process.env.INIT_ADMIN_USERNAME || "admin";
  const adminPassword = process.env.INIT_ADMIN_PASSWORD || "admin123";
  const passwordHash = await bcrypt.hash(adminPassword, 10);
  await prisma.user.upsert({
    where: { username: adminUsername },
    update: { passwordHash, role: "ADMIN", isActive: true, tenantId: tenant.id },
    create: { username: adminUsername, passwordHash, role: "ADMIN", tenantId: tenant.id }
  });
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
