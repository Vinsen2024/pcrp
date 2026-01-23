import fs from "fs";
import path from "path";
import crypto from "crypto";
import { uploadBufferToCos } from "./cos.js";

const LOCAL_DIR = process.env.LOCAL_UPLOAD_DIR || "/tmp/import-review-uploads";

function ensureLocalDir() {
  if (!fs.existsSync(LOCAL_DIR)) fs.mkdirSync(LOCAL_DIR, { recursive: true });
}

export async function storeBuffer({ buffer, fileName, mime }) {
  const hasCos = !!(process.env.COS_SECRET_ID && process.env.COS_SECRET_KEY && process.env.COS_BUCKET && process.env.COS_REGION);
  if (hasCos) {
    return uploadBufferToCos({ buffer, fileName, mime });
  }

  ensureLocalDir();
  const hash = crypto.createHash("sha1").update(buffer).digest("hex");
  const ext = mime?.includes("png") ? "png" : mime?.includes("jpeg") ? "jpg" : "bin";
  const localName = `${hash}.${ext}`;
  const localPath = path.join(LOCAL_DIR, localName);
  fs.writeFileSync(localPath, buffer);
  return {
    cosKey: `local:${localName}`,
    url: `/api/files/${encodeURIComponent(localName)}`,
    size: buffer.length
  };
}

export function getLocalFilePath(localName) {
  return path.join(LOCAL_DIR, localName);
}
