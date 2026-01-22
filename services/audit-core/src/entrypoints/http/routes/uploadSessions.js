import express from "express";
import multer from "multer";
import { v4 as uuidv4 } from "uuid";
import { prisma } from "../../../server/src/services/prisma.js";
import { broadcastToSession } from "../../ws/ws.js";
import { storeBuffer } from "../../../server/src/services/storage.js";
import { asyncHandler } from "../../../server/src/utils/asyncHandler.js";

const router = express.Router();
const upload = multer({ limits: { fileSize: 10 * 1024 * 1024 } }); // 10MB

router.post("/", asyncHandler(async (req, res) => {
  const { taskId } = req.body;
  const boundTaskId = Number(taskId);
  if (!Number.isFinite(boundTaskId)) return res.status(400).json({ error: "taskId required" });

  const now = new Date();
  const existing = await prisma.uploadSession.findFirst({
    where: {
      boundTaskId,
      expireAt: { gt: now }
    },
    orderBy: { createdAt: "desc" }
  });
  if (existing) {
    const baseUrl = process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3000}`;
    const mobileUrl = `${baseUrl}/m/upload?sessionId=${existing.id}`;
    return res.json({ sessionId: existing.id, mobileUrl, expireAt: existing.expireAt });
  }

  const sessionId = uuidv4();
  const expireAt = new Date(Date.now() + 10 * 60 * 1000);

  await prisma.uploadSession.create({
    data: { id: sessionId, expireAt, boundTaskId, createdBy: req.user.username }
  });

  const baseUrl = process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3000}`;
  const mobileUrl = `${baseUrl}/m/upload?sessionId=${sessionId}`;

  res.json({ sessionId, mobileUrl, expireAt });
}));

router.get("/:sessionId/files", asyncHandler(async (req, res) => {
  const { sessionId } = req.params;
  const files = await prisma.reviewAttachment.findMany({
    where: { uploadSessionId: sessionId },
    orderBy: { createdAt: "asc" }
  });
  res.json(files);
}));

// base64 upload
router.post("/:sessionId/files", asyncHandler(async (req, res) => {
  const { sessionId } = req.params;
  const session = await prisma.uploadSession.findUnique({ where: { id: sessionId } });
  if (!session || session.expireAt < new Date()) return res.status(400).json({ error: "session expired" });

  const { fileBase64, fileName, mime } = req.body;
  if (!fileBase64) return res.status(400).json({ error: "fileBase64 required" });

  const base64 = String(fileBase64).includes(",") ? String(fileBase64).split(",")[1] : String(fileBase64);
  const buffer = Buffer.from(base64, "base64");

  const stored = await storeBuffer({ buffer, fileName: fileName || "upload.jpg", mime: mime || "image/jpeg" });

  const att = await prisma.reviewAttachment.create({
    data: {
      uploadSessionId: sessionId,
      cosKey: stored.cosKey,
      url: stored.url,
      mime: mime || "image/jpeg",
      size: stored.size
    }
  });

  broadcastToSession(sessionId, { type: "fileUploaded", data: att });
  res.json(att);
}));

// multipart upload
router.post("/:sessionId/files-multipart", upload.single("file"), asyncHandler(async (req, res) => {
  const { sessionId } = req.params;
  const session = await prisma.uploadSession.findUnique({ where: { id: sessionId } });
  if (!session || session.expireAt < new Date()) return res.status(400).json({ error: "session expired" });

  const file = req.file;
  if (!file) return res.status(400).json({ error: "file required" });

  const stored = await storeBuffer({ buffer: file.buffer, fileName: file.originalname, mime: file.mimetype });

  const att = await prisma.reviewAttachment.create({
    data: {
      uploadSessionId: sessionId,
      cosKey: stored.cosKey,
      url: stored.url,
      mime: file.mimetype,
      size: stored.size
    }
  });

  broadcastToSession(sessionId, { type: "fileUploaded", data: att });
  res.json(att);
}));

export default router;
