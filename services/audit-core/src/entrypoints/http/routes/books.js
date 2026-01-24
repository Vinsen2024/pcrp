import express from "express";
import { getPermanentPassBooks } from "../../../application/use-cases/books/getPermanentPassBooks.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { listBookAssets } from "../../../application/use-cases/assets/listBookAssets.js";
import { createBookAsset } from "../../../application/use-cases/assets/createBookAsset.js";
import { listRiskFacts } from "../../../application/use-cases/assets/listRiskFacts.js";

const router = express.Router();

// GET /api/books/permanent-pass
// Returns books whose latest (most recent) review decision is PASS with PERMANENT passType.job
router.get("/permanent-pass", async (req, res) => {
  const deps = req.deps;
  const payload = await getPermanentPassBooks({ deps, req });
  return res.json(payload);
});

// GET /api/books/:bookId/assets
router.get("/:bookId/assets", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await listBookAssets({ deps, req });
  if (payload?.body?.error) return res.status(payload.status).json(payload.body);
  return res.json(payload);
}));

// POST /api/books/:bookId/assets
router.post("/:bookId/assets", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await createBookAsset({ deps, req });
  if (payload?.body?.error) return res.status(payload.status).json(payload.body);
  return res.json(payload);
}));

// GET /api/books/:bookId/risk-facts
router.get("/:bookId/risk-facts", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await listRiskFacts({ deps, req });
  if (payload?.body?.error) return res.status(payload.status).json(payload.body);
  return res.json(payload);
}));

export default router;
