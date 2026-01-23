import express from "express";
import multer from "multer";
import { prisma } from "../../../server/src/services/prisma";
import { createPrismaRepos } from "../../../infrastructure/persistence/prisma/index.js";
import { requireRoleAny } from "../middleware/auth.js";
import { getImportTemplate } from "../../../application/use-cases/imports/getImportTemplate.js";
import { importTasks } from "../../../application/use-cases/imports/importTasks.js";

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// GET /api/import/template?taskType=ORDER&source=RBS
router.get("/template", requireRoleAny(["ADMIN", "TENANT_ADMIN"]), async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = createPrismaRepos(prisma);
  const result = await getImportTemplate({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  res.setHeader("Content-Type", result.file.contentType);
  res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(result.file.filename)}`);
  return res.send(result.file.buffer);
});

// POST /api/import/tasks?taskType=ORDER&source=RBS (multipart: file)
router.post("/tasks", requireRoleAny(["ADMIN", "TENANT_ADMIN"]), upload.single("file"), async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user, file: req.file };
  const deps = createPrismaRepos(prisma);
  const result = await importTasks({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
});

export default router;
