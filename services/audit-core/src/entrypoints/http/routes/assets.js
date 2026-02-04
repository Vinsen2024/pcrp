import express from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import { createAssetAnnotation } from "../../../application/use-cases/assets/createAssetAnnotation.js";
import { updateAssetAnnotation } from "../../../application/use-cases/assets/updateAssetAnnotation.js";
import { deleteAssetAnnotation } from "../../../application/use-cases/assets/deleteAssetAnnotation.js";
import { annotationToRiskFact } from "../../../application/use-cases/assets/annotationToRiskFact.js";
import { createRecognitionJob } from "../../../application/use-cases/assets/createRecognitionJob.js";
import { listRecognitionJobs } from "../../../application/use-cases/assets/listRecognitionJobs.js";
import { deleteBookAsset } from "../../../application/use-cases/assets/deleteBookAsset.js";

const router = express.Router();

// POST /api/assets/:assetId/annotations
router.post("/:assetId/annotations", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await createAssetAnnotation({ deps, req });
  if (payload?.body?.error) return res.status(payload.status).json(payload.body);
  return res.json(payload);
}));

// PATCH /api/assets/:assetId/annotations/:annotationId
router.patch("/:assetId/annotations/:annotationId", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await updateAssetAnnotation({ deps, req });
  if (payload?.body?.error) return res.status(payload.status).json(payload.body);
  return res.json(payload);
}));

// DELETE /api/assets/:assetId/annotations/:annotationId
router.delete("/:assetId/annotations/:annotationId", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await deleteAssetAnnotation({ deps, req });
  if (payload?.body?.error) return res.status(payload.status).json(payload.body);
  return res.json(payload);
}));

// DELETE /api/assets/:assetId
router.delete("/:assetId", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await deleteBookAsset({ deps, req });
  if (payload?.body?.error) return res.status(payload.status).json(payload.body);
  return res.json(payload);
}));

// POST /api/assets/:assetId/annotations/:annotationId/to-risk-fact
router.post("/:assetId/annotations/:annotationId/to-risk-fact", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await annotationToRiskFact({ deps, req });
  if (payload?.body?.error) return res.status(payload.status).json(payload.body);
  return res.json(payload);
}));

// POST /api/assets/:assetId/recognition-jobs
router.post("/:assetId/recognition-jobs", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await createRecognitionJob({ deps, req });
  if (payload?.body?.error) return res.status(payload.status).json(payload.body);
  return res.json(payload);
}));

// GET /api/assets/:assetId/recognition-jobs
router.get("/:assetId/recognition-jobs", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await listRecognitionJobs({ deps, req });
  if (payload?.body?.error) return res.status(payload.status).json(payload.body);
  return res.json(payload);
}));

export default router;
