import express from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import { listTasks } from "../../../application/use-cases/listTasks.js";
import { getTask } from "../../../application/use-cases/getTask.js";
import { getTaskDecision } from "../../../application/use-cases/reviewDecisions/getTaskDecision.js";
import { getDecisionHistory } from "../../../application/use-cases/reviewDecisions/getDecisionHistory.js";
import { saveDecisionDraft } from "../../../application/use-cases/reviewDecisions/saveDecisionDraft.js";
import { submitDecision } from "../../../application/use-cases/reviewDecisions/submitDecision.js";
import { reviseSubmittedDecision } from "../../../application/use-cases/reviewDecisions/reviseSubmittedDecision.js";
import { reviewAgainTask } from "../../../application/use-cases/reviewDecisions/reviewAgainTask.js";
import { createManualTask } from "../../../application/use-cases/reviewTasks/createManualTask.js";
import { requireRoleAny } from "../middleware/auth.js";

const router = express.Router();

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const payload = await listTasks({ deps: req.deps, req });
    return res.json(payload);
  }),
);

router.get(
  "/:taskId",
  asyncHandler(async (req, res) => {
    const payload = await getTask({ deps: req.deps, req });
    if (payload?.error) return res.status(payload.status).json({ error: payload.error });
    return res.json(payload);
  }),
);

router.get(
  "/:taskId/decision",
  asyncHandler(async (req, res) => {
    const payload = await getTaskDecision({ deps: req.deps, req });
    return res.status(payload.status).json(payload.body);
  }),
);

router.get(
  "/:taskId/decision/history",
  asyncHandler(async (req, res) => {
    const payload = await getDecisionHistory({ deps: req.deps, req });
    return res.status(payload.status).json(payload.body);
  }),
);

router.post(
  "/:taskId/decision/draft",
  asyncHandler(async (req, res) => {
    const payload = await saveDecisionDraft({ deps: req.deps, req });
    return res.status(payload.status).json(payload.body);
  }),
);

router.post(
  "/:taskId/decision/submit",
  asyncHandler(async (req, res) => {
    const payload = await submitDecision({ deps: req.deps, req });
    return res.status(payload.status).json(payload.body);
  }),
);

router.put(
  "/:taskId/decision/submitted",
  asyncHandler(async (req, res) => {
    const payload = await reviseSubmittedDecision({ deps: req.deps, req });
    return res.status(payload.status).json(payload.body);
  }),
);

router.post(
  "/:taskId/review-again",
  asyncHandler(async (req, res) => {
    const payload = await reviewAgainTask({ deps: req.deps, req });
    return res.status(payload.status).json(payload.body);
  }),
);

router.post(
  "/manual",
  requireRoleAny(["ADMIN", "TENANT_ADMIN"]),
  asyncHandler(async (req, res) => {
    const payload = await createManualTask({ deps: req.deps, req });
    return res.status(payload.status).json(payload.body);
  }),
);

export default router;
