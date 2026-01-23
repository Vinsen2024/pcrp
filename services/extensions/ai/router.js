import express from "express";
import { prisma } from "../../audit-core/src/infrastructure/persistence/prisma/client.js";
import { requireRole } from "../../audit-core/src/entrypoints/http/middleware/auth.js";
import { recordUsage } from "../../audit-core/server/src/services/metering.js";

const router = express.Router();

function buildPrompt({ task, book, signals, config }) {
  const termSignals = signals.filter((s) => s.dimension === "SENSITIVE_TERM");
  const entitySignals = signals.filter((s) => s.dimension === "SENSITIVE_ENTITY");
  const lines = [
    config.prompt || "你是审读系统的AI助手，请基于图书信息、风险点与历史记录，给出风险概要、可能问题与建议处置。",
    "",
    `图书信息: ${book?.title || "-"} / ${book?.author || "-"} / ${book?.publisher || "-"} / ISBN ${task.isbn}`,
    `机审结果: ${task.machineResult || "-"}`,
  ];
  if (termSignals.length) {
    lines.push("敏感词:");
    for (const t of termSignals) {
      const term = t.evidence?.term || "";
      const context = t.evidence?.context || "";
      lines.push(`- ${term}${context ? `（${context}）` : ""}`);
    }
  }
  if (entitySignals.length) {
    lines.push("敏感实体:");
    for (const e of entitySignals) {
      const type = e.evidence?.type || "";
      const value = e.evidence?.value || "";
      lines.push(`- ${type}: ${value}`);
    }
  }
  return lines.join("\n");
}

router.get("/config", async (req, res) => {
  const cfg = await prisma.aiConfig.findFirst({ orderBy: [{ updatedAt: "desc" }] });
  if (!cfg) {
    return res.json({
      apiUrl: "",
      apiKey: "",
      model: "",
      prompt: "",
      temperature: 0.2,
      maxTokens: 512,
    });
  }
  res.json({
    apiUrl: cfg.apiUrl,
    apiKey: req.user?.role === "ADMIN" ? cfg.apiKey : "",
    model: cfg.model,
    prompt: cfg.prompt || "",
    temperature: cfg.temperature,
    maxTokens: cfg.maxTokens,
  });
});

router.post("/config", requireRole("ADMIN"), async (req, res) => {
  const { apiUrl, apiKey, model, prompt, temperature, maxTokens } = req.body || {};
  if (!apiUrl || !model) {
    return res.status(400).json({ error: "apiUrl and model are required" });
  }
  const existing = await prisma.aiConfig.findFirst({ orderBy: [{ updatedAt: "desc" }] });
  if (existing) {
    await prisma.aiConfig.update({
      where: { id: existing.id },
      data: {
        apiUrl: String(apiUrl),
        apiKey: String(apiKey || ""),
        model: String(model),
        prompt: String(prompt || ""),
        temperature: Number.isFinite(Number(temperature)) ? Number(temperature) : existing.temperature,
        maxTokens: Number.isFinite(Number(maxTokens)) ? Number(maxTokens) : existing.maxTokens,
      }
    });
  } else {
    await prisma.aiConfig.create({
      data: {
        apiUrl: String(apiUrl),
        apiKey: String(apiKey || ""),
        model: String(model),
        prompt: String(prompt || ""),
        temperature: Number.isFinite(Number(temperature)) ? Number(temperature) : 0.2,
        maxTokens: Number.isFinite(Number(maxTokens)) ? Number(maxTokens) : 512,
      }
    });
  }
  const usageId = await recordUsage({ req, serviceName: "AI", mode: "config", units: 0 });
  res.json({ ok: true, usageId });
});

router.post("/semantic", async (req, res) => {
  const { taskId } = req.body || {};
  if (!taskId) return res.status(400).json({ error: "taskId required" });

  const task = await prisma.reviewTask.findUnique({ where: { id: Number(taskId) } });
  if (!task) return res.status(404).json({ error: "task not found" });

  const config = await prisma.aiConfig.findFirst({ orderBy: [{ updatedAt: "desc" }] });
  if (!config || !config.apiUrl || !config.model) {
    return res.status(400).json({ error: "AI config missing" });
  }

  const book = await prisma.book.findUnique({ where: { isbn: task.isbn } });
  const signals = await prisma.riskSignal.findMany({ where: { isbn: task.isbn }, orderBy: [{ createdAt: "desc" }] });
  const prompt = buildPrompt({ task, book, signals, config });

  try {
    const resp = await fetch(config.apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: config.model,
        messages: [{ role: "user", content: prompt }],
        temperature: config.temperature,
        max_tokens: config.maxTokens,
      }),
    });

    if (!resp.ok) {
      const text = await resp.text();
      return res.status(500).json({ error: text || "AI request failed" });
    }

    const data = await resp.json();
    const text = data?.choices?.[0]?.message?.content || "";
    if (!text) return res.status(500).json({ error: "AI empty response" });

    await prisma.riskSignal.create({
      data: {
        isbn: task.isbn,
        recordId: null,
        dimension: "AI_SEMANTIC",
        evidence: { text, model: config.model },
        source: "ai",
      }
    });

    const usageId = await recordUsage({ req, serviceName: "AI", mode: "semantic" });
    res.json({ text, usageId });
  } catch (e) {
    res.status(500).json({ error: String(e?.message || e) });
  }
});

export default router;
