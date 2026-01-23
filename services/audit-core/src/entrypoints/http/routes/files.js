import express from "express";
import path from "path";
import { prisma } from "../../../server/src/services/prisma";
import { createPrismaRepos } from "../../../infrastructure/persistence/prisma/index.js";
import { createStorageService } from "../../../infrastructure/storage/storageService.js";
import { getLocalFile } from "../../../application/use-cases/files/getLocalFile.js";

const router = express.Router();

router.get("/:localName", async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = { ...createPrismaRepos(prisma), storageService: createStorageService() };
  const result = await getLocalFile({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).end();
  return res.sendFile(path.resolve(result.filePath));
});

export default router;
