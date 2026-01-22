import express from "express";
import { prisma } from "../../../server/src/services/prisma.js";
import { asyncHandler } from "../../../server/src/utils/asyncHandler.js";
import { getMachineReviewConfig } from "../../../application/use-cases/machineReview/getMachineReviewConfig.js";
import { updateMachineReviewConfig } from "../../../application/use-cases/machineReview/updateMachineReviewConfig.js";
import { listMachineReviewJobs } from "../../../application/use-cases/machineReview/listMachineReviewJobs.js";
import { listMachineReviewFindings } from "../../../application/use-cases/machineReview/listMachineReviewFindings.js";
import { submitMachineReviewFeedback } from "../../../application/use-cases/machineReview/submitMachineReviewFeedback.js";
import { testMachineReview } from "../../../application/use-cases/machineReview/testMachineReview.js";
import { runMachineReview } from "../../../application/use-cases/machineReview/runMachineReview.js";

const router = express.Router();

router.get("/config", asyncHandler(async (req, res) => {
  const payload = await getMachineReviewConfig({ prisma, req });
  return res.json(payload);
}));

router.put("/config", asyncHandler(async (req, res) => {
  const payload = await updateMachineReviewConfig({ prisma, req });
  return res.json(payload);
}));

router.get("/jobs", asyncHandler(async (req, res) => {
  const payload = await listMachineReviewJobs({ prisma, req });
  return res.json(payload);
}));

router.get("/findings", asyncHandler(async (req, res) => {
  const payload = await listMachineReviewFindings({ prisma, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.post("/findings/:id/feedback", asyncHandler(async (req, res) => {
  const payload = await submitMachineReviewFeedback({ prisma, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.post("/test", asyncHandler(async (req, res) => {
  const payload = await testMachineReview({ prisma, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.post("/run", asyncHandler(async (req, res) => {
  const payload = await runMachineReview({ prisma, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

export default router;
