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


router.get("/rules", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await listMachineReviewRules({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.get("/rules/:ruleId", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await getMachineReviewRuleDetail({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.get("/findings", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await listMachineReviewFindings({ deps, req });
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
