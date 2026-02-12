import express from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getMachineReviewConfig } from "../../../application/use-cases/machineReview/getMachineReviewConfig.js";
import { updateMachineReviewConfig } from "../../../application/use-cases/machineReview/updateMachineReviewConfig.js";
import { listMachineReviewJobs } from "../../../application/use-cases/machineReview/listMachineReviewJobs.js";
import { listMachineReviewFindings } from "../../../application/use-cases/machineReview/listMachineReviewFindings.js";
import { getMachineReviewFindingDetail } from "../../../application/use-cases/machineReview/getMachineReviewFindingDetail.js";
import { submitMachineReviewFeedback } from "../../../application/use-cases/machineReview/submitMachineReviewFeedback.js";
import { runMachineReview } from "../../../application/use-cases/machineReview/runMachineReview.js";
import { scanMachineReview } from "../../../application/use-cases/machineReview/scanMachineReview.js";
import { listMachineReviewRules } from "../../../application/use-cases/machineReview/listMachineReviewRules.js";
import { getMachineReviewRuleDetail } from "../../../application/use-cases/machineReview/getMachineReviewRuleDetail.js";
import { importMachineReviewListItems } from "../../../application/use-cases/machineReview/importMachineReviewListItems.js";
import { validateMachineReviewListPublish } from "../../../application/use-cases/machineReview/validateMachineReviewListPublish.js";
import { createMachineReviewRule } from "../../../application/use-cases/machineReview/createMachineReviewRule.js";
import { updateMachineReviewRule } from "../../../application/use-cases/machineReview/updateMachineReviewRule.js";
import { markMachineReviewRuleReady } from "../../../application/use-cases/machineReview/markMachineReviewRuleReady.js";
import { disableMachineReviewRule } from "../../../application/use-cases/machineReview/disableMachineReviewRule.js";
import { publishMachineReviewRuleFast } from "../../../application/use-cases/machineReview/publishMachineReviewRuleFast.js";
import { publishMachineReviewRuleset } from "../../../application/use-cases/machineReview/publishMachineReviewRuleset.js";
import { deleteMachineReviewRule } from "../../../application/use-cases/machineReview/deleteMachineReviewRule.js";
import { listMachineReviewRulesetHistory } from "../../../application/use-cases/machineReview/listMachineReviewRulesetHistory.js";
import { listElementRuleReferences, listRuleElementReferences } from "../../../application/use-cases/machineReview/ruleReferences.js";
import { queryMachineReviewFindingsAudit } from "../../../application/use-cases/machineReview/queryMachineReviewFindingsAudit.js";
import { replayMachineReviewBundle } from "../../../application/use-cases/machineReview/replayMachineReviewBundle.js";
import { validateDimensionReason } from "./riskDimensionValidation.js";

const router = express.Router();

router.get("/config", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await getMachineReviewConfig({ deps, req });
  return res.json(payload);
}));

router.put("/config", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await updateMachineReviewConfig({ deps, req });
  return res.json(payload);
}));

router.get("/jobs", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await listMachineReviewJobs({ deps, req });
  return res.json(payload);
}));



router.post("/lists/:id/items/import", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const tenantId = req.user?.tenantId || null;
  if (!tenantId) return res.status(400).json({ ok: false, error: "tenantId is required" });
  const role = String(req.user?.role || "");
  if (!["ADMIN", "TENANT_ADMIN"].includes(role)) {
    return res.status(403).json({ ok: false, error: "forbidden" });
  }

  const listId = Number(req.params.id);
  const result = await importMachineReviewListItems({
    deps,
    tenantId,
    listId,
    matchValuesText: req.body?.matchValuesText,
    reason: req.body?.reason == null ? null : String(req.body.reason).trim() || null,
    enabled: req.body?.enabled !== false,
  });
  return res.json({ ok: true, ...result });
}));

router.post("/lists/:id/publish", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const tenantId = req.user?.tenantId || null;
  if (!tenantId) return res.status(400).json({ ok: false, error: "tenantId is required" });
  const role = String(req.user?.role || "");
  if (!["ADMIN", "TENANT_ADMIN"].includes(role)) {
    return res.status(403).json({ ok: false, error: "forbidden" });
  }

  const listId = Number(req.params.id);
  const result = await validateMachineReviewListPublish({ deps, tenantId, listId });
  if (!result.ok) {
    return res.status(409).json({
      ok: false,
      code: "LIST_MUTUAL_EXCLUSION_CONFLICT",
      message: "黑白名单存在冲突 ISBN，发布失败",
      conflictCount: result.conflictCount,
      conflictSamples: result.conflictSamples,
    });
  }

  return res.json({ ok: true, ...result });
}));

router.get("/rules", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await listMachineReviewRules({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));


router.get("/rulesets/active", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await listMachineReviewRules({ deps, req, query: {} });
  const active = payload?.activeRuleset || {};
  return res.json({
    executionRulesetHash: active.executionRulesetHash || null,
    effectiveAt: active.effectiveAt || null,
  });
}));

router.get("/rulesets/history", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await listMachineReviewRulesetHistory({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));


router.get("/rules/:ruleId", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await getMachineReviewRuleDetail({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.get("/elements/:elementId/references", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await listElementRuleReferences({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.get("/rules/:ruleId/references", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await listRuleElementReferences({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.get("/elements/terms/suggest", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const tenantId = Number(req.user?.tenantId || 0);
  if (!tenantId) return res.status(400).json({ ok: false, error: "tenantId is required" });
  const query = String(req.query?.query || "").trim();
  const pageSizeRaw = Number.parseInt(String(req.query?.pageSize || "10"), 10);
  const pageSize = Number.isFinite(pageSizeRaw) && pageSizeRaw > 0 ? Math.min(pageSizeRaw, 50) : 10;
  if (!query) return res.json({ ok: true, items: [] });

  const payload = await deps.sensitiveLibraryRepo.listTerms({
    tenantId,
    page: 1,
    pageSize,
    query,
  });
  const items = (Array.isArray(payload?.items) ? payload.items : []).map((item) => ({
    id: item.id,
    elementId: `TERM:${item.id}`,
    term: item.term,
    language: item.language || "ZH",
    dimension: item.dimension || "",
    reasonCode: item.reasonCode || null,
    level: item.level || "MEDIUM",
    enabled: item.enabled !== false,
  }));
  return res.json({ ok: true, items });
}));

router.post("/elements/terms/ensure", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const tenantId = Number(req.user?.tenantId || 0);
  if (!tenantId) return res.status(400).json({ ok: false, error: "tenantId is required" });

  const term = String(req.body?.term || "").trim();
  const language = String(req.body?.language || "ZH").trim() || "ZH";
  const dimensionCheck = validateDimensionReason(req.body?.dimension, req.body?.reasonCode);
  const levelRaw = String(req.body?.level || "MEDIUM").toUpperCase();
  const level = ["HIGH", "MEDIUM", "LOW"].includes(levelRaw) ? levelRaw : "MEDIUM";
  if (!term) return res.status(400).json({ ok: false, error: "term is required" });
  if (!dimensionCheck.ok) return res.status(400).json({ ok: false, error: dimensionCheck.message });

  const existingList = await deps.sensitiveLibraryRepo.listTerms({
    tenantId,
    page: 1,
    pageSize: 20,
    query: term,
  });
  const existing = (Array.isArray(existingList?.items) ? existingList.items : []).find((item) => String(item?.term || "").trim() === term);
  if (existing) {
    return res.json({
      ok: true,
      created: false,
      item: {
        id: existing.id,
        elementId: `TERM:${existing.id}`,
        term: existing.term,
        language: existing.language || "ZH",
        dimension: existing.dimension,
        reasonCode: existing.reasonCode || null,
        level: existing.level || "MEDIUM",
        enabled: existing.enabled !== false,
      },
    });
  }

  const created = await deps.sensitiveLibraryRepo.createTerm({
    tenantId,
    data: {
      term,
      language,
      aliases: [],
      variants: [],
      synonyms: [],
      dimension: dimensionCheck.dimension,
      reasonCode: dimensionCheck.reasonCode,
      level,
      enabled: true,
    },
  });
  return res.json({
    ok: true,
    created: true,
    item: {
      id: created.id,
      elementId: `TERM:${created.id}`,
      term: created.term,
      language: created.language || "ZH",
      dimension: created.dimension,
      reasonCode: created.reasonCode || null,
      level: created.level || "MEDIUM",
      enabled: created.enabled !== false,
    },
  });
}));


router.post("/rules", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await createMachineReviewRule({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.patch("/rules/:ruleId", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await updateMachineReviewRule({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.delete("/rules/:ruleId", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await deleteMachineReviewRule({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.post("/rules/:ruleId/ready", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await markMachineReviewRuleReady({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.post("/rules/:ruleId/disable", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await disableMachineReviewRule({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.post("/rules/:ruleId/publish-fast", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await publishMachineReviewRuleFast({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.post("/ruleset/publish", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await publishMachineReviewRuleset({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.get("/findings", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await listMachineReviewFindings({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.get("/findings/audit", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await queryMachineReviewFindingsAudit({ deps, req });
  return res.json(payload);
}));

router.get("/replay", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await replayMachineReviewBundle({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.get("/findings/:id", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await getMachineReviewFindingDetail({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.post("/findings/:id/feedback", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await submitMachineReviewFeedback({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.post("/test", asyncHandler(async (req, res) => {
  // 可选：生产环境保护，防止误调用
  if (process.env.NODE_ENV === "production") {
    return res.status(404).json({ code: 404, message: "Not Found" });
  }

  const deps = req.deps;

  const { testMachineReview } = await import(
    "../../../application/use-cases/machineReview/testMachineReview.js"
  );

  const payload = await testMachineReview({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.post("/run", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await runMachineReview({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.post("/scan", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const result = await scanMachineReview({ deps, req });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
}));

export default router;
