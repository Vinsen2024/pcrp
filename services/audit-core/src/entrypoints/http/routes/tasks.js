import express from "express";
import { prisma } from "../../../server/src/services/prisma.js";
import { asyncHandler } from "../../../server/src/utils/asyncHandler.js";
import { createPrismaRepos } from "../../../infrastructure/persistence/prisma/index.js";
import { listTasks } from "../../../application/use-cases/listTasks.js";
import { getTask } from "../../../application/use-cases/getTask.js";
import { listTaskAttachments } from "../../../application/use-cases/listTaskAttachments.js";
import { deleteTaskAttachment } from "../../../application/use-cases/deleteTaskAttachment.js";
import { lockTask } from "../../../application/use-cases/lockTask.js";
import { unlockTask } from "../../../application/use-cases/unlockTask.js";
import { submitTaskReview } from "../../../application/use-cases/submitTaskReview.js";

const router = express.Router();

// GET /api/tasks
router.get("/", asyncHandler(async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await listTasks({ deps, req });
  return res.json(payload);
}));

// GET /api/tasks/:taskId
router.get("/:taskId", asyncHandler(async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await getTask({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

// GET /api/tasks/:taskId/attachments
router.get("/:taskId/attachments", asyncHandler(async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await listTaskAttachments({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

// DELETE /api/tasks/:taskId/attachments/:attachmentId
router.delete("/:taskId/attachments/:attachmentId", asyncHandler(async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await deleteTaskAttachment({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

// POST /api/tasks/:taskId/lock
router.post("/:taskId/lock", asyncHandler(async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await lockTask({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

// POST /api/tasks/:taskId/unlock
router.post("/:taskId/unlock", asyncHandler(async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await unlockTask({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

// POST /api/tasks/:taskId/submit
router.post("/:taskId/submit", asyncHandler(async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await submitTaskReview({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
}));

export default router;
