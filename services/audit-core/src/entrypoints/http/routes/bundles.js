import express from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireRoleAny } from '../middleware/auth.js';
import { publishRuleBundle } from '../../../application/use-cases/bundles/publishRuleBundle.js';
import { getActiveRuleBundle } from '../../../application/use-cases/bundles/getActiveRuleBundle.js';
import { getRuleBundleById } from '../../../application/use-cases/bundles/getRuleBundleById.js';
import { activateRuleBundle } from '../../../application/use-cases/bundles/activateRuleBundle.js';
import { listRuleBundles } from '../../../application/use-cases/bundles/listRuleBundles.js';
import { getRuleBundleImpact } from '../../../application/use-cases/bundles/getRuleBundleImpact.js';

const router = express.Router();

router.get('/active', asyncHandler(async (req, res) => {
  const payload = await getActiveRuleBundle({ deps: req.deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error, publishReport: payload.publishReport || null });
  return res.json(payload);
}));

router.get('/', asyncHandler(async (req, res) => {
  const payload = await listRuleBundles({ deps: req.deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error, publishReport: payload.publishReport || null });
  return res.json(payload);
}));

router.get('/:id/impact', asyncHandler(async (req, res) => {
  const payload = await getRuleBundleImpact({ deps: req.deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error, publishReport: payload.publishReport || null });
  return res.json(payload);
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const payload = await getRuleBundleById({ deps: req.deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error, publishReport: payload.publishReport || null });
  return res.json(payload);
}));

router.post('/publish', requireRoleAny(['ADMIN', 'TENANT_ADMIN']), asyncHandler(async (req, res) => {
  const payload = await publishRuleBundle({ deps: req.deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error, publishReport: payload.publishReport || null });
  return res.json(payload);
}));

router.post('/:id/activate', requireRoleAny(['ADMIN', 'TENANT_ADMIN']), asyncHandler(async (req, res) => {
  const payload = await activateRuleBundle({ deps: req.deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error, publishReport: payload.publishReport || null });
  return res.json(payload);
}));

export default router;
