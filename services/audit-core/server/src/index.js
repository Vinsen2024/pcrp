import express from "express";
import cors from "cors";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { createServer } from "http";
import "dotenv/config";

import { prisma } from "./services/prisma.js";
import createApiRouter from "../../src/entrypoints/http/apiRouter.js";
import { initWs } from "../../src/entrypoints/ws/initWs.js";
import createExtensionsRouter from "../../src/entrypoints/http/extensionsRouter.js";
import { createPrismaRepos } from "../../src/infrastructure/persistence/prisma/index.js";
import { createStorageService } from "../../src/infrastructure/storage/storageService.js";
import { createUploadSessionNotifier } from "../../src/infrastructure/notifications/uploadSessionNotifier.js";
import { createMeteringService } from "../../src/infrastructure/metering/meteringService.js";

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

const createRequestDeps = () => ({
  prisma,
  ...createPrismaRepos(prisma),
  storageService: createStorageService(),
  uploadSessionNotifier: createUploadSessionNotifier(),
  meteringService: createMeteringService(),
});

const apiRouter = createApiRouter({ createRequestDeps });
const extensionsRouter = createExtensionsRouter({ createRequestDeps });

app.use("/api", apiRouter);
app.use("/api", extensionsRouter);

app.use((err, req, res, next) => {
  console.error("[server] unhandled error", err);
  if (res.headersSent) return next(err);
  const status = Number(err?.status) || Number(err?.statusCode) || 500;
  const message = err?.message || "Internal Server Error";
  res.status(status).json({ code: status, message });
});

// ==================
// static web (Vite build output)
// ==================
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const defaultWebDist = path.resolve(__dirname, "../../web/dist");
const webDist = process.env.WEB_DIST || defaultWebDist;

if (fs.existsSync(webDist)) {
  app.use(express.static(webDist));

  const indexPath = path.join(webDist, "index.html");

  const injectScript = `<script>
    window.platformSignalsErr = window.platformSignalsErr ?? null;
    window.setPlatformSignalsErr = window.setPlatformSignalsErr ?? function (v) {
      window.platformSignalsErr = v;
    };
  </script>`;

  app.get("*", (_req, res) => {
    try {
      let html = fs.readFileSync(indexPath, "utf-8");

      if (html.includes("</head>")) {
        html = html.replace("</head>", `${injectScript}</head>`);
      } else {
        html = `${injectScript}\n${html}`;
      }

      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.status(200).send(html);
    } catch (e) {
      console.error("[server] failed to serve index.html", e);
      res.status(500).send("Failed to load app");
    }
  });
} else {
  console.warn(`[server] web dist not found at ${webDist}`);
}

const port = Number(process.env.PORT || 3000);
const httpServer = createServer(app);
initWs(httpServer);

httpServer.listen(port, () => {
  console.log(`[server] listening on ${port}`);
});
