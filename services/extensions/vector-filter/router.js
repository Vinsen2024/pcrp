import express from "express";
import { vectorFilterClient } from "../../audit-core/apps/server/src/shared/clients/vectorFilterClient.js";
import { prisma } from "../../audit-core/apps/server/src/services/prisma.js";

const router = express.Router();

router.post("/evaluate", async (req, res) => {
  const { text, topic, taskId } = req.body || {};
  if (!text || !String(text).trim()) {
    return res.status(400).json({ message: "text is required" });
  }

  const mode = (process.env.VECTOR_FILTER_MODE || "local").toLowerCase();
  const userId = Number.isFinite(Number(req.user?.id)) ? Number(req.user.id) : null;
  let result;
  let error;

  try {
    result = await vectorFilterClient.evaluate(String(text), topic);
  } catch (err) {
    error = err;
  }

  await prisma.usageLog.create({
    data: {
      tenantId: null,
      userId,
      serviceName: "VECTOR_FILTER",
      units: 1,
      mode,
    },
  });

  if (error) {
    const message = String(error?.message || "vector filter service unavailable");
    return res.status(502).json({
      risk_score: 0,
      hit_topic: null,
      evidence: `Vector filter service unavailable (${message}).`,
    });
  }

  if (taskId !== undefined && taskId !== null) {
    const task = await prisma.reviewTask.findUnique({ where: { id: Number(taskId) } });
    if (!task) {
      return res.status(404).json({ error: "task not found" });
    }
    await prisma.riskSignal.create({
      data: {
        isbn: task.isbn,
        recordId: null,
        dimension: "SEMANTIC",
        evidence: JSON.stringify({
          score: result.risk_score,
          topic: result.hit_topic,
          evidence: result.evidence,
        }),
        source: "VECTOR_FILTER",
        severity: result.hit_topic ? "medium" : "low",
      },
    });
  }

  return res.json(result);
});

export default router;
