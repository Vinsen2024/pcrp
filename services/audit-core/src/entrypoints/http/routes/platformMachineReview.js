import express from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import { requireEntitlement } from "../middleware/feature.js";
import { testPlatformMachineReview } from "../../../application/use-cases/platformMachineReview/testPlatformMachineReview.js";
import { runPlatformMachineReview } from "../../../application/use-cases/platformMachineReview/runPlatformMachineReview.js";
import { scanPlatformMachineReview } from "../../../application/use-cases/platformMachineReview/scanPlatformMachineReview.js";

const router = express.Router();
router.post("/test", asyncHandler(async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = req.deps;
  const result = await testPlatformMachineReview({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
}));

router.post("/run", requireEntitlement("PLATFORM_MACHINE_REVIEW"), asyncHandler(async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = req.deps;
  const result = await runPlatformMachineReview({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
}));

router.post("/scan", requireEntitlement("PLATFORM_MACHINE_REVIEW"), asyncHandler(async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = req.deps;
  const result = await scanPlatformMachineReview({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
}));

export default router;
