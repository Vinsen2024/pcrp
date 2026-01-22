import express from "express";
import multer from "multer";
import { prisma } from "../../../server/src/services/prisma.js";
import { broadcastToSession } from "../../ws/ws.js";
import { storeBuffer } from "../../../server/src/services/storage.js";
import { asyncHandler } from "../../../server/src/utils/asyncHandler.js";

const router = express.Router();
const upload = multer({ limits: { fileSize: 10 * 1024 * 1024 } }); // 10MB

// List files in a session (public for mobile upload)
router.get("/:sessionId/files", asyncHandler(async (req, res) => {
  const { sessionId } = req.params;
  const files = await prisma.reviewAttachment.findMany({
    where: { uploadSessionId: sessionId },
    orderBy: { createdAt: "asc" },
  });
  res.json(files);
}));

// base64 upload (public for mobile upload)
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
      size: stored.size,
    },
  });

  broadcastToSession(sessionId, { type: "fileUploaded", data: att });
  res.json(att);
}));

// multipart upload (public for mobile upload)
router.post("/:sessionId/files-multipart", upload.single("file"), asyncHandler(async (req, res) => {
  const { sessionId } = req.params;
  const session = await prisma.uploadSession.findUnique({ where: { id: sessionId } });
  if (!session || session.expireAt < new Date()) return res.status(400).json({ error: "session expired" });

  if (!req.file) return res.status(400).json({ error: "file required" });

  const stored = await storeBuffer({
    buffer: req.file.buffer,
    fileName: req.file.originalname || "upload.jpg",
    mime: req.file.mimetype || "image/jpeg",
  });

  const att = await prisma.reviewAttachment.create({
    data: {
      uploadSessionId: sessionId,
      cosKey: stored.cosKey,
      url: stored.url,
      mime: req.file.mimetype || "image/jpeg",
      size: stored.size,
    },
  });

  broadcastToSession(sessionId, { type: "fileUploaded", data: att });
  res.json(att);
}));

export default router;
