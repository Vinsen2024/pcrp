import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
const prisma = new PrismaClient();

async function main() {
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
    ],
    skipDuplicates: true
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
    ],
    skipDuplicates: true
  });

  await prisma.book.createMany({
    data: [
      { isbn: "9787111122334", title: "示例图书A", author: "作者A", publisher: "出版社A", publishDate: "2024-01", binding: "精装" },
      { isbn: "9787111456789", title: "示例图书B", author: "作者B", publisher: "出版社B", publishDate: "2023-11", binding: "平装" },
      { isbn: "9787300000001", title: "示例图书C", author: "作者C", publisher: "出版社C", publishDate: "2022-05", binding: "平装" }
    ],
    skipDuplicates: true
  });

  await prisma.platformBookField.createMany({
    data: [
      { key: "title", label: "书名", dataType: "text", sort: 1 },
      { key: "author", label: "作者/编者", dataType: "text", sort: 2 },
      { key: "publisher", label: "出版社", dataType: "text", sort: 3 },
      { key: "publishDate", label: "出版时间", dataType: "text", sort: 4 },
      { key: "binding", label: "装帧", dataType: "text", sort: 5 },
      { key: "language", label: "语种", dataType: "text", sort: 6 },
      { key: "category", label: "分类", dataType: "text", sort: 7 },
      { key: "series", label: "丛书", dataType: "text", sort: 8 },
      { key: "edition", label: "版次", dataType: "text", sort: 9 }
    ],
    skipDuplicates: true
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
          category: "进口图书",
          series: "示例丛书",
          edition: "第2版"
        }
      }
    ],
    skipDuplicates: true
  });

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
      sensitiveTerms: [],
      sensitiveEntities: [],
      handleActions: {},
      passType: "ONCE",
      remark: "实物抽检记录",
      reviewer: "审读员B"
    }
  });

  // --- init admin user (username/password login) ---
  const adminUsername = process.env.INIT_ADMIN_USERNAME || "admin";
  const adminPassword = process.env.INIT_ADMIN_PASSWORD || "admin123";
  const existingAdmin = await prisma.user.findUnique({ where: { username: adminUsername } });
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(adminPassword, 10);
    await prisma.user.create({
      data: { username: adminUsername, passwordHash, role: "ADMIN" },
    });
    console.log(`✅ Seed admin created: ${adminUsername} / ${adminPassword}`);
  } else {
    console.log("ℹ️ Admin already exists, skip");
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
