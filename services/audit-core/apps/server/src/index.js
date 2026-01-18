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

app.get("/healthz", (_req, res) => res.json({ ok: true }));

app.use("/api", apiRouter);
app.use("/api", mountExtensions());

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
