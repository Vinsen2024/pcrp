import COS from "cos-nodejs-sdk-v5";
import crypto from "crypto";

function extFromMime(mime = "") {
  if (mime.includes("png")) return "png";
  if (mime.includes("jpeg") || mime.includes("jpg")) return "jpg";
  if (mime.includes("webp")) return "webp";
  return "bin";
}

export async function uploadBufferToCos({ buffer, fileName, mime }) {
  const SecretId = process.env.COS_SECRET_ID;
  const SecretKey = process.env.COS_SECRET_KEY;
  const Bucket = process.env.COS_BUCKET;
  const Region = process.env.COS_REGION;

  if (!SecretId || !SecretKey || !Bucket || !Region) {
    throw new Error("COS env not configured");
  }

  const cos = new COS({ SecretId, SecretKey });
  const hash = crypto.createHash("sha1").update(buffer).digest("hex");
  const ext = extFromMime(mime);
  const cosKey = `review/${new Date().toISOString().slice(0, 10)}/${hash}.${ext}`;

  await new Promise((resolve, reject) => {
    cos.putObject(
      {
        Bucket,
        Region,
        Key: cosKey,
        Body: buffer,
        ContentType: mime || "application/octet-stream"
      },
      (err, data) => (err ? reject(err) : resolve(data))
    );
  });

  const url = `https://${Bucket}.cos.${Region}.myqcloud.com/${cosKey}`;
  return { cosKey, url, size: buffer.length };
}
