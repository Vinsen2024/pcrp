import express from "express";
import { prisma } from "../../../infrastructure/persistence/prisma/prismaProvider.js";
import { createPrismaRepos } from "../../../infrastructure/persistence/prisma/index.js";
import { listRecords } from "../../../application/use-cases/records/listRecords.js";
import { updateRecord } from "../../../application/use-cases/records/updateRecord.js";
import { exportRecords } from "../../../application/use-cases/records/exportRecords.js";

const router = express.Router();

// GET /api/records
router.get("/", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await listRecords({ deps, req });
  return res.json(payload);
});

// POST /api/records/:recordId/update
router.post("/:recordId/update", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await updateRecord({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
});

// GET /api/records/export
router.get("/export", async (req, res) => {
  const deps = createPrismaRepos(prisma);
  const payload = await exportRecords({ deps, req });
  res.setHeader("Content-Type", payload.contentType);
  res.setHeader(
    "Content-Disposition",
    `attachment; filename*=UTF-8''${encodeURIComponent(payload.filename)}`
  );
  return res.send(payload.buffer);
});

export default router;
