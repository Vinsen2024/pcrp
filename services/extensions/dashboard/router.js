import express from "express";
import { prisma } from "../../audit-core/src/infrastructure/persistence/prisma/client.js";
import { recordUsage } from "../../audit-core/server/src/services/metering.js";

const router = express.Router();

// 白/黄 = 通过；灰/黑 = 拦截（来自 seed.js 的字典）
const PASS_CODES = ["WHITE_0", "YELLOW_1"];
const BLOCK_CODES = ["GRAY_2", "BLACK_4"];

// GET /api/dashboard
router.get("/", async (req, res) => {
  // JWT payload 里有 username（你登录系统就是用它）
  const username = req.user?.username;

  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const [
    orderPending,
    orderDoneMonth,
    physicalPending,
    physicalDoneMonth,
    passMonth,
    passTotal,
    blockMonth,
    blockTotal,
    myOrderMonth,
    myOrderTotal,
    myPhysicalMonth,
    myPhysicalTotal,
  ] = await Promise.all([
    // 订单待处理（任务表里有 taskType）
    prisma.reviewTask.count({
      where: { taskType: "ORDER", status: { in: ["PENDING", "IN_PROGRESS"] } },
    }),

    // 订单本月完成（记录表需要通过 task 关联过滤 taskType）
    prisma.reviewRecord.count({
      where: { task: { taskType: "ORDER" }, createdAt: { gte: startOfMonth } },
    }),

    // 实物待处理
    prisma.reviewTask.count({
      where: { taskType: "PHYSICAL", status: { in: ["PENDING", "IN_PROGRESS"] } },
    }),

    // 实物本月完成
    prisma.reviewRecord.count({
      where: { task: { taskType: "PHYSICAL" }, createdAt: { gte: startOfMonth } },
    }),

    // 本月通过（白/黄）
    prisma.reviewRecord.count({
      where: { humanResult: { in: PASS_CODES }, createdAt: { gte: startOfMonth } },
    }),

    // 累积通过
    prisma.reviewRecord.count({
      where: { humanResult: { in: PASS_CODES } },
    }),

    // 本月拦截（灰/黑）
    prisma.reviewRecord.count({
      where: { humanResult: { in: BLOCK_CODES }, createdAt: { gte: startOfMonth } },
    }),

    // 累积拦截
    prisma.reviewRecord.count({
      where: { humanResult: { in: BLOCK_CODES } },
    }),

    // 我的订单本月
    prisma.reviewRecord.count({
      where: {
        task: { taskType: "ORDER" },
        reviewer: username || "",
        createdAt: { gte: startOfMonth },
      },
    }),

    // 我的订单累计
    prisma.reviewRecord.count({
      where: {
        task: { taskType: "ORDER" },
        reviewer: username || "",
      },
    }),

    // 我的实物本月
    prisma.reviewRecord.count({
      where: {
        task: { taskType: "PHYSICAL" },
        reviewer: username || "",
        createdAt: { gte: startOfMonth },
      },
    }),

    // 我的实物累计
    prisma.reviewRecord.count({
      where: {
        task: { taskType: "PHYSICAL" },
        reviewer: username || "",
      },
    }),
  ]);

  const usageId = await recordUsage({ req, serviceName: "DASHBOARD", mode: "query" });
  res.json({
    usageId,
    global: {
      orderPending,
      orderDoneMonth,
      physicalPending,
      physicalDoneMonth,
      passMonth,
      passTotal,
      blockMonth,
      blockTotal,
    },
    mine: {
      orderMonth: myOrderMonth,
      orderTotal: myOrderTotal,
      physicalMonth: myPhysicalMonth,
      physicalTotal: myPhysicalTotal,
    },
  });
});

export default router;
