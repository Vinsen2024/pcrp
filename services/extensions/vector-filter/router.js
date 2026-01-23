import express from "express";
import { vectorFilterClient } from "../../audit-core/server/src/shared/clients/vectorFilterClient.js";
import { prisma } from "../../audit-core/src/infrastructure/persistence/prisma/client.js";
import { recordUsage } from "../../audit-core/server/src/services/metering.js";

const router = express.Router();

router.post("/evaluate", async (req, res) => {
  const { text, topic, taskId } = req.body || {};
  if (!text || !String(text).trim()) {
    return res.status(400).json({ message: "text is required" });
  }

  const mode = (process.env.VECTOR_FILTER_MODE || "local").toLowerCase();
  let result;
  let error;

  try {
    result = await vectorFilterClient.evaluate(String(text), topic);
  } catch (err) {
    error = err;
  }

  if (error) {
    const message = String(error?.message || "vector filter service unavailable");
    return res.status(502).json({
      risk_score: 0,
      hit_topic: null,
      evidence: `Vector filter service unavailable (${message}).`,
    });
  }

  const usageId = await recordUsage({ req, serviceName: "VECTOR_FILTER", mode: "evaluate" });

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

  return res.json({ ...result, usageId });
});

export default router;
