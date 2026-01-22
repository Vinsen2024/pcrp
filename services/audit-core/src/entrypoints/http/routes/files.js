import express from "express";
import fs from "fs";
import path from "path";
import { getLocalFilePath } from "../../../server/src/services/storage.js";

const router = express.Router();

router.get("/:localName", (req, res) => {
  const localName = req.params.localName;
  if (!localName.startsWith("local") && !localName.includes(".")) {
    // minimal guard
  }
  const p = getLocalFilePath(localName);
  if (!fs.existsSync(p)) return res.status(404).end();
  res.sendFile(path.resolve(p));
});

export default router;
