import express from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getRuleSelectors } from '../../../application/use-cases/bundles/getRuleSelectors.js';
import { getRuleCoverage } from '../../../application/use-cases/bundles/ruleCoverage.js';

const router = express.Router();

router.get('/selectors', asyncHandler(async (req, res) => {
  const payload = await getRuleSelectors({ deps: req.deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

router.get('/:ruleId/coverage', asyncHandler(async (req, res) => {
  const payload = await getRuleCoverage({ deps: req.deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

export default router;
