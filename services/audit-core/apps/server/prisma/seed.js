import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
const prisma = new PrismaClient();

async function main() {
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

  const defaultEntitlements = [
    { feature: "AI", enabled: false, quota: 0, usedCount: 0 },
    { feature: "VECTOR_FILTER", enabled: false, quota: 0, usedCount: 0 },
    { feature: "PLATFORM_MASTER_DATA", enabled: false, quota: 0, usedCount: 0 },
    { feature: "DASHBOARD", enabled: true, quota: 0, usedCount: 0 },
    { feature: "MACHINE_REVIEW", enabled: true, quota: 20, usedCount: 0 },
  ];

  await Promise.all(
    defaultEntitlements.map((item) =>
      prisma.tenantEntitlement.upsert({
        where: { tenantId_feature: { tenantId: demoTenant.id, feature: item.feature } },
        update: {
          enabled: item.enabled,
          quota: item.quota,
          usedCount: item.usedCount,
        },
        create: { tenantId: demoTenant.id, ...item },
      })
    )
  );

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

  const dictItems = [
    { dictType: "human_result", code: "WHITE_0", name: "白0", sort: 1 },
    { dictType: "human_result", code: "YELLOW_1", name: "黄1", sort: 2 },
    { dictType: "human_result", code: "GRAY_2", name: "灰2", sort: 3 },
    { dictType: "human_result", code: "BLACK_4", name: "黑4", sort: 4 },
    { dictType: "pass_type", code: "ONCE", name: "单次通过", sort: 1 },
    { dictType: "pass_type", code: "PERMANENT", name: "永久通过", sort: 2 },
    { dictType: "sensitive_reason", code: "POLITICS", name: "政治敏感", sort: 1 },
    { dictType: "sensitive_reason", code: "RELIGION", name: "宗教敏感", sort: 2 },
    { dictType: "sensitive_reason", code: "OTHER", name: "其他", sort: 99 }
  ];
  await Promise.all(
    dictItems.map((item) =>
      prisma.dictItem.upsert({
        where: { dictType_code: { dictType: item.dictType, code: item.code } },
        update: { name: item.name, sort: item.sort, enabled: item.enabled ?? true },
        create: item
      })
    )
  );

  const existingAiConfig = await prisma.aiConfig.findFirst();
  if (!existingAiConfig) {
    await prisma.aiConfig.create({
      data: {
        apiUrl: "https://api.example.com/v1/chat/completions",
        apiKey: "sk-demo",
        model: "gpt-4o-mini",
        prompt: "你是审读系统的AI助手，请基于图书信息、风险点与历史记录，给出风险概要、可能问题与建议处置。",
        temperature: 0.2,
        maxTokens: 512
      }
    });
  }

  const existingConfig = await prisma.machineReviewConfig.findFirst();
  if (!existingConfig) {
    await prisma.machineReviewConfig.create({
      data: { enabled: true, autoRun: true, quota: 20, usedCount: 0 }
    });
  }

  const books = [
    { isbn: "9787111122334", title: "示例图书A", author: "作者A", publisher: "出版社A", publishDate: "2024-01", binding: "精装", coverUrl: "https://placehold.co/160x220/png?text=Cover+A" },
    { isbn: "9787111456789", title: "示例图书B", author: "作者B", publisher: "出版社B", publishDate: "2023-11", binding: "平装", coverUrl: "https://placehold.co/160x220/png?text=Cover+B" },
    { isbn: "9787300000001", title: "示例图书C", author: "作者C", publisher: "出版社C", publishDate: "2022-05", binding: "平装", coverUrl: "https://placehold.co/160x220/png?text=Cover+C" },
    { isbn: "9787000000002", title: "示例图书D", author: "作者D", publisher: "出版社D", publishDate: "2024-03", binding: "精装", coverUrl: "https://placehold.co/160x220/png?text=Cover+D" },
    { isbn: "9787000000003", title: "示例图书E", author: "作者E", publisher: "出版社E", publishDate: "2023-07", binding: "平装", coverUrl: "https://placehold.co/160x220/png?text=Cover+E" }
  ];
  await Promise.all(
    books.map((book) =>
      prisma.book.upsert({
        where: { isbn: book.isbn },
        update: book,
        create: book
      })
    )
  );

  const platformBookFields = [
    { key: "title", label: "书名", dataType: "text", sort: 1 },
    { key: "author", label: "作者/编者", dataType: "text", sort: 2 },
    { key: "publisher", label: "出版社", dataType: "text", sort: 3 },
    { key: "publishDate", label: "出版时间", dataType: "text", sort: 4 },
    { key: "binding", label: "装帧", dataType: "text", sort: 5 },
    { key: "language", label: "语种", dataType: "text", sort: 6 },
    { key: "category", label: "分类", dataType: "text", sort: 7 },
    { key: "series", label: "丛书", dataType: "text", sort: 8 },
    { key: "edition", label: "版次", dataType: "text", sort: 9 }
  ];
  await Promise.all(
    platformBookFields.map((field) =>
      prisma.platformBookField.upsert({
        where: { key: field.key },
        update: field,
        create: field
      })
    )
  );

  const platformBooks = [
    {
      isbn: "9787111122334",
      data: {
        title: "示例图书A（平台主库）",
        author: "作者A",
        publisher: "出版社A",
        publishDate: "2024-01",
        binding: "精装",
        language: "中文",
        category: "进口图书",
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
        category: "科技图书",
        series: "测试丛书",
        edition: "第1版"
      }
    }
  ];
  await Promise.all(
    platformBooks.map((book) => {
      const payload = { ...book, data: JSON.stringify(book.data) };
      return prisma.platformBook.upsert({
        where: { isbn: book.isbn },
        update: { data: payload.data },
        create: payload
      });
    })
  );

  const existingOrder = await prisma.order.findFirst({ where: { orderNo: "RBS-2026-0001" } });
  if (!existingOrder) {
    // Orders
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

    // Pending tasks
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

    // Done sample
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
        sensitiveTerms: JSON.stringify([{ term: "敏感词1", context: "上下文示例A" }, { term: "敏感词2", context: "上下文示例B" }]),
        sensitiveEntities: JSON.stringify([{ type: "作者", value: "作者A" }, { type: "出版社", value: "出版社A" }]),
        handleActions: JSON.stringify({ redact: [{ page: 13, text: "xxx", note: "" }], tear: [14, 15], stamp: true, other: { text: "" } }),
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
        actions: JSON.stringify({ redact: [{ page: 13, text: "xxx" }], tear: [14, 15], stamp: true }),
        remark: "测试数据：处置后通过",
        reviewer: "审读员A"
      }
    });

    await prisma.riskSignal.createMany({
      data: [
        {
          isbn: doneTask.isbn,
          dimension: "SENSITIVE_TERM",
          evidence: JSON.stringify({ term: "敏感词1", context: "上下文示例A" }),
          source: "human",
          severity: "high"
        },
        {
          isbn: doneTask.isbn,
          dimension: "SENSITIVE_TERM",
          evidence: JSON.stringify({ term: "敏感词2", context: "上下文示例B" }),
          source: "human",
          severity: "medium"
        },
        {
          isbn: doneTask.isbn,
          dimension: "SENSITIVE_ENTITY",
          evidence: JSON.stringify({ type: "作者", value: "作者A" }),
          source: "human"
        },
        {
          isbn: doneTask.isbn,
          dimension: "AI_SEMANTIC",
          evidence: JSON.stringify({ text: "AI提示：该书涉及政治敏感话题，建议进行删改与加盖审核章后放行。", model: "gpt-4o-mini" }),
          source: "ai"
        }
      ]
    });

    // Physical sample record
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
        sensitiveTerms: JSON.stringify([]),
        sensitiveEntities: JSON.stringify([]),
        sensitiveTopics: JSON.stringify([]),
        handleActions: JSON.stringify({}),
        passType: "ONCE",
        remark: "实物抽检记录",
        reviewer: "审读员B"
      }
    });

   // Review page sample tasks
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
        summary: JSON.stringify({ totalHits: 2, categories: { 政治: 1, 宗教: 1 } }),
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
          category: "政治",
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
          category: "宗教",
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
        evidence: JSON.stringify({ text: "AI提示：该书在政治与宗教类敏感项上有命中，建议关注对应章节。" }),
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
  }

  // --- init admin user (username/password login) ---
  const adminUsername = process.env.INIT_ADMIN_USERNAME || "admin";
  const adminPassword = process.env.INIT_ADMIN_PASSWORD || "admin123";
  const existingAdmin = await prisma.user.findUnique({ where: { username: adminUsername } });
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(adminPassword, 10);
    await prisma.user.create({
      data: { username: adminUsername, passwordHash, role: "ADMIN", tenantId: demoTenant.id },
    });
    console.log(`✅ Seed admin created: ${adminUsername} / ${adminPassword}`);
  } else {
    if (!existingAdmin.tenantId) {
      await prisma.user.update({
        where: { id: existingAdmin.id },
        data: { tenantId: demoTenant.id },
      });
    }
    console.log("ℹ️ Admin already exists, skip");
  }

  const platformAdmin = await prisma.user.findUnique({ where: { username: "platadmin" } });
  if (!platformAdmin) {
    const passwordHash = await bcrypt.hash("platadmin123", 10);
    await prisma.user.create({
      data: {
        username: "platadmin",
        displayName: "平台管理员",
        passwordHash,
        role: "ADMIN",
        tenantId: tenant.id,
      },
    });
    console.log("✅ Seed platform admin created: platadmin / platadmin123");
  }

  const tenantAdmin = await prisma.user.findUnique({ where: { username: "useradmin" } });
  if (!tenantAdmin) {
    const passwordHash = await bcrypt.hash("useradmin123", 10);
    await prisma.user.create({
      data: {
        username: "useradmin",
        displayName: "租户管理员",
        passwordHash,
        role: "TENANT_ADMIN",
        tenantId: tenant.id,
      },
    });
    console.log("✅ Seed tenant admin created: useradmin / useradmin123");
  }

  const tenantMember = await prisma.user.findUnique({ where: { username: "member" } });
  if (!tenantMember) {
    const passwordHash = await bcrypt.hash("member123", 10);
    await prisma.user.create({
      data: {
        username: "member",
        displayName: "租户成员",
        passwordHash,
        role: "REVIEWER",
        tenantId: tenant.id,
      },
    });
    console.log("✅ Seed tenant member created: member / member123");
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
