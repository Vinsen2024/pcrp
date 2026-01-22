import express from "express";
import { prisma } from "../../../server/src/services/prisma.js";
import { asyncHandler } from "../../../server/src/utils/asyncHandler.js";
import { createPrismaRepos } from "../../../infrastructure/persistence/prisma/index.js";
import { createMeteringService } from "../../../infrastructure/metering/meteringService.js";
import { getMachineReviewConfig } from "../../../application/use-cases/machineReview/getMachineReviewConfig.js";
import { updateMachineReviewConfig } from "../../../application/use-cases/machineReview/updateMachineReviewConfig.js";
import { listMachineReviewJobs } from "../../../application/use-cases/machineReview/listMachineReviewJobs.js";
import { listMachineReviewFindings } from "../../../application/use-cases/machineReview/listMachineReviewFindings.js";
import { submitMachineReviewFeedback } from "../../../application/use-cases/machineReview/submitMachineReviewFeedback.js";
import { testMachineReview } from "../../../application/use-cases/machineReview/testMachineReview.js";
import { runMachineReview } from "../../../application/use-cases/machineReview/runMachineReview.js";

const router = express.Router();

router.get("/config", asyncHandler(async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await getMachineReviewConfig({ deps, req });
  return res.json(payload);
}));

router.put("/config", asyncHandler(async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await updateMachineReviewConfig({ deps, req });
  return res.json(payload);
}));

router.get("/jobs", asyncHandler(async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await listMachineReviewJobs({ deps, req });
  return res.json(payload);
}));

router.get("/findings", asyncHandler(async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await listMachineReviewFindings({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.post("/findings/:id/feedback", asyncHandler(async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await submitMachineReviewFeedback({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.post("/test", asyncHandler(async (req, res) => {
  const deps = { ...createPrismaRepos(prisma), meteringService: createMeteringService() };
  const payload = await testMachineReview({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.post("/run", asyncHandler(async (req, res) => {
  const deps = { ...createPrismaRepos(prisma), meteringService: createMeteringService() };
  const payload = await runMachineReview({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

export default router;
