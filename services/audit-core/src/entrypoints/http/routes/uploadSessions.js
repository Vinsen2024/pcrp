import express from "express";
import multer from "multer";
import { prisma } from "../../../server/src/services/prisma";
import { createPrismaRepos } from "../../../infrastructure/persistence/prisma/index.js";
import { createStorageService } from "../../../infrastructure/storage/storageService.js";
import { createUploadSessionNotifier } from "../../../infrastructure/notifications/uploadSessionNotifier.js";
import { asyncHandler } from "../../../server/src/utils/asyncHandler.js";
import { createUploadSession } from "../../../application/use-cases/uploadSessions/createUploadSession.js";
import { listUploadSessionFiles } from "../../../application/use-cases/uploadSessions/listUploadSessionFiles.js";
import { uploadSessionBase64File } from "../../../application/use-cases/uploadSessions/uploadSessionBase64File.js";
import { uploadSessionMultipartFile } from "../../../application/use-cases/uploadSessions/uploadSessionMultipartFile.js";

const router = express.Router();
const upload = multer({ limits: { fileSize: 10 * 1024 * 1024 } }); // 10MB

router.post("/", asyncHandler(async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = {
    ...createPrismaRepos(prisma),
    storageService: createStorageService(),
    uploadSessionNotifier: createUploadSessionNotifier(),
  };
  const result = await createUploadSession({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
}));

router.get("/:sessionId/files", asyncHandler(async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = {
    ...createPrismaRepos(prisma),
    storageService: createStorageService(),
    uploadSessionNotifier: createUploadSessionNotifier(),
  };
  const result = await listUploadSessionFiles({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
}));

// base64 upload
router.post("/:sessionId/files", asyncHandler(async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = {
    ...createPrismaRepos(prisma),
    storageService: createStorageService(),
    uploadSessionNotifier: createUploadSessionNotifier(),
  };
  const result = await uploadSessionBase64File({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
}));

// multipart upload
router.post("/:sessionId/files-multipart", upload.single("file"), asyncHandler(async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user, file: req.file };
  const deps = {
    ...createPrismaRepos(prisma),
    storageService: createStorageService(),
    uploadSessionNotifier: createUploadSessionNotifier(),
  };
  const result = await uploadSessionMultipartFile({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
}));

export default router;
