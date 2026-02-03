import express from "express";
import { getPermanentPassBooks } from "../../../application/use-cases/books/getPermanentPassBooks.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { listBookAssets } from "../../../application/use-cases/assets/listBookAssets.js";
import { createBookAsset } from "../../../application/use-cases/assets/createBookAsset.js";
import { listRiskFacts } from "../../../application/use-cases/assets/listRiskFacts.js";
import { createManualRiskFact } from "../../../application/use-cases/assets/createManualRiskFact.js";
import { updateManualRiskFact } from "../../../application/use-cases/assets/updateManualRiskFact.js";
import { deleteManualRiskFact } from "../../../application/use-cases/assets/deleteManualRiskFact.js";
import { getBookDecision } from "../../../application/use-cases/reviewDecisions/getBookDecision.js";
import { listDecisionEvents } from "../../../application/use-cases/books/listDecisionEvents.js";

const router = express.Router();

// GET /api/books/permanent-pass
// Returns books whose latest review decision is PASS_FOREVER with GLOBAL scope.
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

// POST /api/books/:bookId/risk-facts
router.post("/:bookId/risk-facts", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await createManualRiskFact({ deps, req });
  if (payload?.body?.error) return res.status(payload.status).json(payload.body);
  return res.json(payload);
}));

// PATCH /api/books/:bookId/risk-facts/:riskFactId
router.patch("/:bookId/risk-facts/:riskFactId", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await updateManualRiskFact({ deps, req });
  if (payload?.body?.error) return res.status(payload.status).json(payload.body);
  return res.json(payload);
}));

// DELETE /api/books/:bookId/risk-facts/:riskFactId
router.delete("/:bookId/risk-facts/:riskFactId", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await deleteManualRiskFact({ deps, req });
  if (payload?.body?.error) return res.status(payload.status).json(payload.body);
  return res.json(payload);
}));

// GET /api/books/:bookId/decision-events
router.get("/:bookId/decision-events", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await listDecisionEvents({ deps, req });
  if (payload?.body?.error) return res.status(payload.status).json(payload.body);
  return res.status(payload.status).json(payload.body);
}));

// GET /api/books/:bookId/decision
router.get("/:bookId/decision", asyncHandler(async (req, res) => {
  const deps = req.deps;
  const payload = await getBookDecision({ deps, req });
  return res.status(payload.status).json(payload.body);
}));

export default router;
