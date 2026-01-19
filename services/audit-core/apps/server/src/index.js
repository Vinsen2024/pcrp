import express from "express";
import cors from "cors";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { createServer } from "http";

import apiRouter from "./routes/index.js";
import { initWs } from "./ws.js";
import { mountExtensions } from "./extensions/index.js";

const app = express();
app.use(cors());
app.use(express.json({ limit: "25mb" }));

process.on("unhandledRejection", (reason) => {
  console.error("[server] unhandledRejection", reason);
});

process.on("uncaughtException", (error) => {
  console.error("[server] uncaughtException", error);
});

app.get("/healthz", (_req, res) => res.json({ ok: true }));

if (process.env.ENABLE_TEST_ROUTES === "true") {
  app.get("/api/__test/error", () => {
    throw new Error("test error");
  });
}

app.use("/api", apiRouter);
app.use("/api", mountExtensions());

app.use((err, req, res, next) => {
  console.error("[server] unhandled error", err);
  if (res.headersSent) return next(err);
  const status = Number(err?.status) || Number(err?.statusCode) || 500;
  const message = err?.message || "Internal Server Error";
  res.status(status).json({ code: status, message });
});

// static web (Vite build output)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const defaultWebDist = path.resolve(__dirname, "../../web/dist");
const webDist = process.env.WEB_DIST || defaultWebDist;

if (fs.existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get("*", (req, res) => res.sendFile(path.join(webDist, "index.html")));
} else {
  console.warn(`[server] web dist not found at ${webDist}`);
}

const port = Number(process.env.PORT || 3000);
const httpServer = createServer(app);
initWs(httpServer);

httpServer.listen(port, () => {
  console.log(`[server] listening on ${port}`);
});
