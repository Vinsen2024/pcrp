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

  // --- init admin user early (needed by reviewDecision seed) ---
  const adminUsername = process.env.INIT_ADMIN_USERNAME || "admin";
  const adminPassword = process.env.INIT_ADMIN_PASSWORD || "admin123";
  let seedAdminUser = await prisma.user.findUnique({ where: { username: adminUsername } });
  if (!seedAdminUser) {
    const passwordHash = await bcrypt.hash(adminPassword, 10);
    seedAdminUser = await prisma.user.create({
      data: { username: adminUsername, passwordHash, role: "ADMIN", tenantId: demoTenant.id },
    });
    console.log(`✅ Seed admin created: ${adminUsername} / ${adminPassword}`);
  } else {
    if (!seedAdminUser.tenantId) {
      await prisma.user.update({
        where: { id: seedAdminUser.id },
        data: { tenantId: demoTenant.id },
      });
    }
    console.log("ℹ️ Admin already exists, skip");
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

  const flowBooks = [
    { isbn: "9787010000004", title: "流程测试书籍01", author: "流程作者1", publisher: "流程出版社1", publishDate: "2024-01", binding: "平装" },
    { isbn: "9787010000005", title: "流程测试书籍02", author: "流程作者2", publisher: "流程出版社2", publishDate: "2024-02", binding: "精装" },
    { isbn: "9787010000006", title: "流程测试书籍03", author: "流程作者3", publisher: "流程出版社3", publishDate: "2024-03", binding: "平装" },
    { isbn: "9787010000007", title: "流程测试书籍04", author: "流程作者4", publisher: "流程出版社4", publishDate: "2024-04", binding: "精装" },
    { isbn: "9787010000008", title: "流程测试书籍05", author: "流程作者5", publisher: "流程出版社5", publishDate: "2024-05", binding: "平装" },
    { isbn: "9787010000009", title: "流程测试书籍06", author: "流程作者6", publisher: "流程出版社6", publishDate: "2024-06", binding: "精装" },
    { isbn: "9787010000010", title: "流程测试书籍07", author: "流程作者7", publisher: "流程出版社7", publishDate: "2024-07", binding: "平装" },
    { isbn: "9787010000011", title: "流程测试书籍08", author: "流程作者8", publisher: "流程出版社8", publishDate: "2024-08", binding: "精装" },
    { isbn: "9787010000012", title: "流程测试书籍09", author: "流程作者9", publisher: "流程出版社9", publishDate: "2024-09", binding: "平装" },
    { isbn: "9787010000013", title: "流程测试书籍10", author: "流程作者10", publisher: "流程出版社10", publishDate: "2024-10", binding: "精装" }
  ];
  await Promise.all(
    flowBooks.map((book) =>
      prisma.book.upsert({
        where: { isbn: book.isbn },
        update: { ...book, coverUrl: `https://placehold.co/160x220/png?text=${encodeURIComponent(book.title)}` },
        create: { ...book, coverUrl: `https://placehold.co/160x220/png?text=${encodeURIComponent(book.title)}` }
      })
    )
  );

  const sensitiveTerms = [
    { term: "涉政人物", dimension: "政治" },
    { term: "极端组织", dimension: "安全" },
    { term: "宗教集会", dimension: "宗教" },
    { term: "敏感事件", dimension: "政治" },
    { term: "违法出版", dimension: "合规" },
    { term: "暴力描写", dimension: "暴力" },
    { term: "不良导向", dimension: "其它" },
    { term: "谣言传播", dimension: "社会" },
    { term: "低俗内容", dimension: "低俗" },
    { term: "色情描写", dimension: "色情" }
  ];
  for (const item of sensitiveTerms) {
    const exists = await prisma.sensitiveTerm.findFirst({ where: { term: item.term, dimension: item.dimension } });
    if (!exists) {
      await prisma.sensitiveTerm.create({ data: item });
    }
  }

  const tenantTerms = [
    { text: "敏感词组A" },
    { text: "敏感词组B" },
    { text: "敏感词组C" },
    { text: "敏感词组D" },
    { text: "敏感词组E" },
    { text: "敏感词组F" }
  ];
  const tenantTermRecords = [];
  for (const item of tenantTerms) {
    const exists = await prisma.tenantTerm.findFirst({ where: { tenantId: tenant.id, text: item.text } });
    if (exists) {
      tenantTermRecords.push(exists);
    } else {
      tenantTermRecords.push(await prisma.tenantTerm.create({ data: { tenantId: tenant.id, text: item.text } }));
    }
  }

  const groupDefinitions = [
    { name: "测试词组-政治", description: "用于政治类命中测试", members: ["敏感词组A", "敏感词组B", "敏感词组C"] },
    { name: "测试词组-宗教", description: "用于宗教类命中测试", members: ["敏感词组D", "敏感词组E", "敏感词组F"] }
  ];
  const groupRecords = [];
  for (const group of groupDefinitions) {
    let record = await prisma.tenantTermGroup.findFirst({ where: { tenantId: tenant.id, name: group.name } });
    if (!record) {
      record = await prisma.tenantTermGroup.create({
        data: { tenantId: tenant.id, name: group.name, description: group.description }
      });
    }
    groupRecords.push({ ...record, memberTexts: group.members });
  }

  for (const group of groupRecords) {
    const termsForGroup = tenantTermRecords.filter((term) => group.memberTexts.includes(term.text));
    const existingMembers = await prisma.tenantTermGroupMember.findMany({
      where: { groupId: group.id, termId: { in: termsForGroup.map((term) => term.id) } }
    });
    const existingIds = new Set(existingMembers.map((member) => member.termId));
    const newMembers = termsForGroup.filter((term) => !existingIds.has(term.id));
    if (newMembers.length > 0) {
      await prisma.tenantTermGroupMember.createMany({
        data: newMembers.map((term) => ({ groupId: group.id, termId: term.id }))
      });
    }
  }

  const politicalGroup = groupRecords.find((group) => group.name === "测试词组-政治");
  const religionGroup = groupRecords.find((group) => group.name === "测试词组-宗教");
  if (politicalGroup) {
    const pattern = await prisma.tenantPattern.findFirst({ where: { tenantId: tenant.id, name: "测试规则-政治词组" } });
    if (!pattern) {
      await prisma.tenantPattern.create({
        data: {
          tenantId: tenant.id,
          name: "测试规则-政治词组",
          tag: "政治",
          type: "simple_hit",
          enabled: true,
          score: 5,
          configJson: JSON.stringify({ termGroupId: politicalGroup.id })
        }
      });
    }
  }
  if (politicalGroup && religionGroup) {
    const pattern = await prisma.tenantPattern.findFirst({ where: { tenantId: tenant.id, name: "测试规则-政治近距宗教" } });
    if (!pattern) {
      await prisma.tenantPattern.create({
        data: {
          tenantId: tenant.id,
          name: "测试规则-政治近距宗教",
          tag: "交叉风险",
          type: "near",
          enabled: true,
          score: 8,
          configJson: JSON.stringify({ anchorGroupId: politicalGroup.id, contextGroupId: religionGroup.id, distance: 20, scope: "segment" })
        }
      });
    }
  }

  const platformBookFields = [
    { key: "title", label: "书名", dataType: "text", sort: 1 },
    { key: "author", label: "作者/编者", dataType: "text", sort: 2 },
    { key: "publisher", label: "出版社", dataType: "text", sort: 3 },
    { key: "publishDate", label: "出版时间", dataType: "text", sort: 4 },
    { key: "binding", label: "装帧", dataType: "text", sort: 5 },
    { key: "language", label: "语种", dataType: "text", sort: 6 },
    { key: "dimension", label: "分类", dataType: "text", sort: 7 },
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

    const doneBook = await prisma.book.findUnique({ where: { isbn: doneTask.isbn } });
    if (doneBook && seedAdminUser) {
      await prisma.reviewDecision.create({
        data: {
          taskId: doneTask.id,
          bookId: doneBook.id,
          decisionType: "PASS_WITH_ACTION",
          scopeType: "GLOBAL",
          actionDetails: JSON.stringify({ redact: [{ page: 13, text: "xxx" }], tear: [14, 15], stamp: true }),
          remark: "测试数据：处置后通过",
          status: "SUBMITTED",
          decidedBy: seedAdminUser.id,
          decidedAt: new Date()
        }
      });
    }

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

    const existingPublishes = await prisma.platformSensitivePublish.count();
    if (existingPublishes === 0) {
      const baseTime = Date.now() - 6 * 24 * 60 * 60 * 1000;
      const publishItems = Array.from({ length: 5 }).map((_, index) => ({
        version: `seed-platform-v${index + 1}`,
        note: `测试发布记录 ${index + 1}`,
        active: index === 4,
        publishedAt: new Date(baseTime + index * 12 * 60 * 60 * 1000),
      }));
      await prisma.platformSensitivePublish.createMany({ data: publishItems });
      const publishes = await prisma.platformSensitivePublish.findMany({
        orderBy: [{ createdAt: "asc" }],
      });
      const assignmentData = publishes.slice(0, 5).map((publish, index) => ({
        tenantId: `seed-tenant-${index + 1}`,
        publishId: publish.id,
      }));
      await prisma.platformSensitiveAssignment.createMany({ data: assignmentData });
    }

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

  const seedTaskIsbns = flowBooks.map((book) => book.isbn);
  const existingSeedTasks = await prisma.reviewTask.findMany({
    where: { source: "SEED", isbn: { in: seedTaskIsbns } }
  });
  const existingSeedIsbns = new Set(existingSeedTasks.map((task) => task.isbn));
  const seedTasks = flowBooks
    .filter((book) => !existingSeedIsbns.has(book.isbn))
    .map((book, index) => ({
      taskType: "ORDER",
      source: "SEED",
      status: "PENDING",
      isbn: book.isbn,
      machineResult: index % 3 === 0 ? "YELLOW_1" : index % 3 === 1 ? "WHITE_0" : "GRAY_2",
      usePlatformData: index % 2 === 0
    }));
  if (seedTasks.length > 0) {
    await prisma.reviewTask.createMany({ data: seedTasks });
  }

  // Admin user already created above; ensure tenantId is set
  const existingAdmin = await prisma.user.findUnique({ where: { username: adminUsername } });
  if (existingAdmin && !existingAdmin.tenantId) {
    await prisma.user.update({
      where: { id: existingAdmin.id },
      data: { tenantId: demoTenant.id },
    });
  }

  const assessmentSeedAdmin = await prisma.user.findUnique({ where: { username: adminUsername } });
  const assessmentSeedTerms = [
    { term: "星火密语", dimension: "书名", reasonCode: "书名命中", level: "HIGH" },
    { term: "禁书作者", dimension: "作者", reasonCode: "作者命中", level: "MEDIUM" },
    { term: "黑潮秘闻", dimension: "简介", reasonCode: "简介命中", level: "MEDIUM" },
  ];
  for (const item of assessmentSeedTerms) {
    const existing = await prisma.sensitiveLibraryTerm.findFirst({
      where: { tenantId: demoTenant.id, term: item.term, dimension: item.dimension },
    });
    if (existing) {
      await prisma.sensitiveLibraryTerm.update({
        where: { id: existing.id },
        data: {
          reasonCode: item.reasonCode,
          level: item.level,
          enabled: true,
          language: "ZH",
        },
      });
    } else {
      await prisma.sensitiveLibraryTerm.create({
        data: {
          tenantId: demoTenant.id,
          term: item.term,
          dimension: item.dimension,
          reasonCode: item.reasonCode,
          level: item.level,
          enabled: true,
          language: "ZH",
        },
      });
    }
  }

  const assessmentSeedBook = await prisma.book.upsert({
    where: { isbn: "9787300001234" },
    update: {
      title: "星火密语：测试用敏感书名",
      subtitle: "审读系统联调样书",
      translatedTitle: "Whispers of Spark",
      author: "禁书作者 张三",
      editor: "李四",
      translator: "王五",
      publisher: "演示出版社",
      publishDate: "2026-02",
      language: "中文",
      publishCountry: "中国",
      dimension: "社会科学",
      subject: "敏感词命中演示",
      audience: "成人",
      summary: "本书梳理黑潮秘闻的历史脉络，用于验证审读系统在简介字段的命中效果。",
      authorIntro: "禁书作者 张三，长期从事敏感议题研究。",
      catalog: "第一章 星火密语；第二章 黑潮秘闻",
      otherInfo: "示例数据仅用于测试。",
      binding: "平装",
      edition: "第1版",
      pages: "320",
      size: "16开",
      weight: "520g",
      price: "59.80",
      coverUrl: "https://placehold.co/320x440/png?text=Assessment+Seed",
    },
    create: {
      isbn: "9787300001234",
      title: "星火密语：测试用敏感书名",
      subtitle: "审读系统联调样书",
      translatedTitle: "Whispers of Spark",
      author: "禁书作者 张三",
      editor: "李四",
      translator: "王五",
      publisher: "演示出版社",
      publishDate: "2026-02",
      language: "中文",
      publishCountry: "中国",
      dimension: "社会科学",
      subject: "敏感词命中演示",
      audience: "成人",
      summary: "本书梳理黑潮秘闻的历史脉络，用于验证审读系统在简介字段的命中效果。",
      authorIntro: "禁书作者 张三，长期从事敏感议题研究。",
      catalog: "第一章 星火密语；第二章 黑潮秘闻",
      otherInfo: "示例数据仅用于测试。",
      binding: "平装",
      edition: "第1版",
      pages: "320",
      size: "16开",
      weight: "520g",
      price: "59.80",
      coverUrl: "https://placehold.co/320x440/png?text=Assessment+Seed",
    },
  });

  const existingAssessmentTask = await prisma.reviewTask.findFirst({
    where: { isbn: assessmentSeedBook.isbn, source: "SEED_ASSESSMENT" },
  });
  if (!existingAssessmentTask) {
    await prisma.reviewTask.create({
      data: {
        taskType: "ORDER",
        source: "SEED_ASSESSMENT",
        status: "PENDING",
        isbn: assessmentSeedBook.isbn,
        bookId: assessmentSeedBook.id,
        machineResult: "YELLOW_1",
      },
    });
  }

  const assessmentTerms = await prisma.sensitiveLibraryTerm.findMany({
    where: { tenantId: demoTenant.id, enabled: true },
  });
  const assessmentSnapshot = {
    terms: assessmentTerms.map((term) => ({
      id: term.id,
      term: term.term,
      language: term.language,
      dimension: term.dimension,
      level: term.level,
      enabled: term.enabled,
      createdAt: term.createdAt,
      updatedAt: term.updatedAt,
    })),
    cooccurrences: [],
    lists: { groups: [], items: [] },
    entities: [],
    themes: [],
  };
  const assessmentConfigVersion = "demo-assessment-seed-v1";
  const existingAssessmentRelease = await prisma.sensitiveLibraryRelease.findFirst({
    where: { tenantId: demoTenant.id, configVersion: assessmentConfigVersion },
  });
  await prisma.sensitiveLibraryRelease.updateMany({
    where: { tenantId: demoTenant.id },
    data: { isActive: false },
  });
  if (existingAssessmentRelease) {
    await prisma.sensitiveLibraryRelease.update({
      where: { id: existingAssessmentRelease.id },
      data: {
        status: "PUBLISHED",
        isActive: true,
        termsJson: JSON.stringify(assessmentSnapshot.terms),
        cooccurrencesJson: JSON.stringify(assessmentSnapshot.cooccurrences),
        listsJson: JSON.stringify(assessmentSnapshot.lists),
        entitiesJson: JSON.stringify(assessmentSnapshot.entities),
        themesJson: JSON.stringify(assessmentSnapshot.themes),
        publishedAt: new Date(),
        publishedById: assessmentSeedAdmin?.id || null,
      },
    });
  } else {
    await prisma.sensitiveLibraryRelease.create({
      data: {
        tenantId: demoTenant.id,
        status: "PUBLISHED",
        isActive: true,
        configVersion: assessmentConfigVersion,
        termsJson: JSON.stringify(assessmentSnapshot.terms),
        cooccurrencesJson: JSON.stringify(assessmentSnapshot.cooccurrences),
        listsJson: JSON.stringify(assessmentSnapshot.lists),
        entitiesJson: JSON.stringify(assessmentSnapshot.entities),
        themesJson: JSON.stringify(assessmentSnapshot.themes),
        publishedAt: new Date(),
        publishedById: assessmentSeedAdmin?.id || null,
      },
    });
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

  if (process.env.SEED_DEMO === "1") {
    const demoAuditTenant = await prisma.tenant.upsert({
      where: { code: "demo-sensitive" },
      update: {
        name: "敏感库演示租户",
        shortName: "敏感库演示",
        address: "演示地址",
        phone: "010-88888888",
        contactName: "演示管理员",
        contactEmail: "demo-sensitive@example.com",
      },
      create: {
        code: "demo-sensitive",
        name: "敏感库演示租户",
        shortName: "敏感库演示",
        address: "演示地址",
        phone: "010-88888888",
        contactName: "演示管理员",
        contactEmail: "demo-sensitive@example.com",
      },
    });

    await Promise.all(
      defaultEntitlements.map((item) =>
        prisma.tenantEntitlement.upsert({
          where: { tenantId_feature: { tenantId: demoAuditTenant.id, feature: item.feature } },
          update: {
            enabled: item.enabled,
            quota: item.quota,
            usedCount: item.usedCount,
          },
          create: { tenantId: demoAuditTenant.id, ...item },
        })
      )
    );

    const demoAdminUsername = "demo_sensitive_admin";
    const demoAdminUser = await prisma.user.findUnique({ where: { username: demoAdminUsername } });
    let demoAdminId = demoAdminUser?.id;
    if (!demoAdminUser) {
      const passwordHash = await bcrypt.hash("demoSensitive123", 10);
      const createdAdmin = await prisma.user.create({
        data: {
          username: demoAdminUsername,
          displayName: "敏感库演示管理员",
          passwordHash,
          role: "TENANT_ADMIN",
          tenantId: demoAuditTenant.id,
        },
      });
      demoAdminId = createdAdmin.id;
      console.log("✅ Seed demo sensitive admin created: demo_sensitive_admin / demoSensitive123");
    } else if (demoAdminUser.tenantId !== demoAuditTenant.id) {
      const updatedAdmin = await prisma.user.update({
        where: { id: demoAdminUser.id },
        data: { tenantId: demoAuditTenant.id },
      });
      demoAdminId = updatedAdmin.id;
    }

    const demoBook = await prisma.book.upsert({
      where: { isbn: "9787300000999" },
      update: {
        title: "敏感库演示图书",
        author: "演示作者",
        publisher: "演示出版社",
        publishDate: "2024-09",
        binding: "平装",
        coverUrl: "https://placehold.co/160x220/png?text=Demo+Sensitive",
      },
      create: {
        isbn: "9787300000999",
        title: "敏感库演示图书",
        author: "演示作者",
        publisher: "演示出版社",
        publishDate: "2024-09",
        binding: "平装",
        coverUrl: "https://placehold.co/160x220/png?text=Demo+Sensitive",
      },
    });

    const existingDemoTask = await prisma.reviewTask.findFirst({
      where: { isbn: demoBook.isbn, source: "SEED_DEMO" },
    });
    if (!existingDemoTask) {
      await prisma.reviewTask.create({
        data: {
          taskType: "ORDER",
          source: "SEED_DEMO",
          status: "PENDING",
          isbn: demoBook.isbn,
          bookId: demoBook.id,
          machineResult: "YELLOW_1",
        },
      });
    }

    const demoTerm =
      (await prisma.sensitiveLibraryTerm.findFirst({
        where: { tenantId: demoAuditTenant.id, term: "演示敏感词", dimension: "演示分类" },
      })) ||
      (await prisma.sensitiveLibraryTerm.create({
        data: {
          tenantId: demoAuditTenant.id,
          term: "演示敏感词",
          language: "ZH",
          dimension: "演示分类",
          level: "HIGH",
          enabled: true,
        },
      }));

    const demoCooccurrence =
      (await prisma.sensitiveLibraryCooccurrence.findFirst({
        where: { tenantId: demoAuditTenant.id, anchor: "演示锚点" },
      })) ||
      (await prisma.sensitiveLibraryCooccurrence.create({
        data: {
          tenantId: demoAuditTenant.id,
          anchor: "演示锚点",
          companionsJson: JSON.stringify(["组合词A", "组合词B"]),
          slop: 48,
          level: "MEDIUM",
          enabled: true,
        },
      }));

    let demoGroup = await prisma.sensitiveListGroup.findFirst({
      where: { tenantId: demoAuditTenant.id, listType: "BLACK", name: "演示清单组" },
    });
    if (!demoGroup) {
      demoGroup = await prisma.sensitiveListGroup.create({
        data: {
          tenantId: demoAuditTenant.id,
          name: "演示清单组",
          listType: "BLACK",
          enabled: true,
          createdBy: demoAdminId,
        },
      });
    }

    const demoItems = [
      { matchValue: demoBook.isbn, reason: "演示命中 ISBN" },
      { matchValue: "9787300000998", reason: "演示备用 ISBN" },
    ];
    for (const item of demoItems) {
      const existingItem = await prisma.sensitiveListItem.findFirst({
        where: {
          tenantId: demoAuditTenant.id,
          groupId: demoGroup.id,
          matchType: "ISBN",
          matchValue: item.matchValue,
        },
      });
      if (!existingItem) {
        await prisma.sensitiveListItem.create({
          data: {
            tenantId: demoAuditTenant.id,
            groupId: demoGroup.id,
            matchType: "ISBN",
            matchValue: item.matchValue,
            reason: item.reason,
            enabled: true,
          },
        });
      }
    }

    const snapshotGroups = [{ id: demoGroup.id, name: demoGroup.name, groupName: demoGroup.name, listType: demoGroup.listType }];
    const snapshotItems = await prisma.sensitiveListItem.findMany({
      where: { tenantId: demoAuditTenant.id, groupId: demoGroup.id, enabled: true, matchType: "ISBN" },
    });

    const demoSnapshot = {
      terms: [
        {
          id: demoTerm.id,
          term: demoTerm.term,
          language: demoTerm.language,
          dimension: demoTerm.dimension,
          level: demoTerm.level,
          enabled: demoTerm.enabled,
          createdAt: demoTerm.createdAt,
          updatedAt: demoTerm.updatedAt,
        },
      ],
      cooccurrences: [
        {
          id: demoCooccurrence.id,
          anchor: demoCooccurrence.anchor,
          companions: JSON.parse(demoCooccurrence.companionsJson || "[]"),
          slop: demoCooccurrence.slop,
          level: demoCooccurrence.level,
          enabled: demoCooccurrence.enabled,
          createdAt: demoCooccurrence.createdAt,
          updatedAt: demoCooccurrence.updatedAt,
        },
      ],
      lists: {
        groups: snapshotGroups,
        items: snapshotItems.map((item) => ({
          id: item.id,
          groupId: item.groupId,
          matchType: item.matchType,
          matchValue: item.matchValue,
          reason: item.reason,
        })),
      },
      entities: [],
      themes: [],
    };

    const demoConfigVersion = "demo-seed-v1";
    const existingDemoRelease = await prisma.sensitiveLibraryRelease.findFirst({
      where: { tenantId: demoAuditTenant.id, configVersion: demoConfigVersion },
    });
    await prisma.sensitiveLibraryRelease.updateMany({
      where: { tenantId: demoAuditTenant.id },
      data: { isActive: false },
    });
    if (existingDemoRelease) {
      await prisma.sensitiveLibraryRelease.update({
        where: { id: existingDemoRelease.id },
        data: {
          tenantId: demoAuditTenant.id,
          status: "PUBLISHED",
          isActive: true,
          termsJson: JSON.stringify(demoSnapshot.terms),
          cooccurrencesJson: JSON.stringify(demoSnapshot.cooccurrences),
          listsJson: JSON.stringify(demoSnapshot.lists),
          entitiesJson: JSON.stringify([]),
          themesJson: JSON.stringify([]),
          publishedAt: new Date(),
          publishedById: demoAdminId,
        },
      });
    } else {
      await prisma.sensitiveLibraryRelease.create({
        data: {
          tenantId: demoAuditTenant.id,
          status: "PUBLISHED",
          isActive: true,
          configVersion: demoConfigVersion,
          termsJson: JSON.stringify(demoSnapshot.terms),
          cooccurrencesJson: JSON.stringify(demoSnapshot.cooccurrences),
          listsJson: JSON.stringify(demoSnapshot.lists),
          entitiesJson: JSON.stringify([]),
          themesJson: JSON.stringify([]),
          publishedAt: new Date(),
          publishedById: demoAdminId,
        },
      });
    }

    console.log("✅ Seed demo sensitive library data prepared");
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
