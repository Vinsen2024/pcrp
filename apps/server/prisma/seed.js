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

  await prisma.book.createMany({
    data: [
      { isbn: "9787111122334", title: "示例图书A", author: "作者A", publisher: "出版社A" },
      { isbn: "9787111456789", title: "示例图书B", author: "作者B", publisher: "出版社B" },
      { isbn: "9787300000001", title: "示例图书C", author: "作者C", publisher: "出版社C" }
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
      sensitiveTerms: ["敏感词1", "敏感词2"],
      handleActions: { redact: [{ page: 13, text: "xxx", note: "" }], tear: [14, 15], stamp: [], other: { text: "" } },
      passType: "ONCE",
      remark: "测试数据：发现问题页需处理",
      reviewer: "审读员A"
    }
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
