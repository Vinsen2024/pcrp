import express from "express";
import crypto from "crypto";
import { requireRole } from "../middleware/auth.js";

const router = express.Router();

router.use(requireRole("ADMIN"));

function parsePaging(req) {
  const page = Number.parseInt(String(req.query.page || "1"), 10);
  const pageSize = Number.parseInt(String(req.query.pageSize || "20"), 10);
  return {
    page: Number.isFinite(page) && page > 0 ? page : 1,
    pageSize: Number.isFinite(pageSize) && pageSize > 0 ? pageSize : 20,
  };
}

function normalizeLevel(level) {
  const raw = String(level || "").toUpperCase();
  if (["HIGH", "MEDIUM", "LOW"].includes(raw)) return raw;
  return null;
}

function normalizeLanguage(language) {
  if (language == null || language === "") return "EN";
  const raw = String(language).trim();
  return raw || "EN";
}

function normalizeSlop(slop) {
  if (slop == null || slop === "") return 60;
  const parsed = Number.parseInt(String(slop), 10);
  if (!Number.isFinite(parsed) || parsed < 0) return 60;
  return parsed;
}

function formatTimestamp(date = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
  ].join("");
}

function generateConfigVersion() {
  const stamp = formatTimestamp(new Date());
  const random = crypto.randomBytes(3).toString("hex");
  return `${stamp}-${random}`;
}

async function buildSnapshot(deps, tenantId) {
  const [terms, cooccurrences, lists] = await Promise.all([
    deps.sensitiveLibraryRepo.getEnabledTermsSnapshot(),
    deps.sensitiveLibraryRepo.getEnabledCooccurrenceSnapshot(),
    tenantId != null ? deps.sensitiveListRepo.getEnabledListSnapshot(tenantId) : { groups: [], items: [] },
  ]);
  return { terms, cooccurrences, lists };
}

function handleRouteError(res, error, fallbackMessage) {
  const status = Number(error?.status) || 500;
  const message = String(error?.message || fallbackMessage);
  return res.status(status).json({ ok: false, message });
}

router.get("/terms", async (req, res) => {
  const deps = req.deps;
  const { page, pageSize } = parsePaging(req);
  const payload = await deps.sensitiveLibraryRepo.listTerms({
    page,
    pageSize,
    query: req.query.query,
    enabled: req.query.enabled,
  });
  return res.json({ ok: true, ...payload });
});

router.post("/terms", async (req, res) => {
  const deps = req.deps;
  const term = String(req.body?.term || "").trim();
  const category = String(req.body?.category || "").trim();
  const level = normalizeLevel(req.body?.level);
  if (!term || !category || !level) {
    return res.status(400).json({ ok: false, message: "term/category/level are required" });
  }
  const created = await deps.sensitiveLibraryRepo.createTerm({
    data: {
      term,
      language: normalizeLanguage(req.body?.language),
      category,
      level,
      enabled: req.body?.enabled !== false,
    },
  });
  return res.json({ ok: true, item: created });
});

router.put("/terms/:id", async (req, res) => {
  const deps = req.deps;
  const id = Number(req.params.id);
  const existing = await deps.sensitiveLibraryRepo.findTermById({ id });
  if (!existing) return res.status(404).json({ ok: false, message: "term not found" });

  const term = String(req.body?.term ?? existing.term).trim();
  const category = String(req.body?.category ?? existing.category).trim();
  const level = normalizeLevel(req.body?.level ?? existing.level);
  if (!term || !category || !level) {
    return res.status(400).json({ ok: false, message: "term/category/level are required" });
  }

  const updated = await deps.sensitiveLibraryRepo.updateTerm({
    id,
    data: {
      term,
      language: normalizeLanguage(req.body?.language ?? existing.language),
      category,
      level,
      enabled: req.body?.enabled ?? existing.enabled,
    },
  });
  return res.json({ ok: true, item: updated });
});

router.patch("/terms/:id/enabled", async (req, res) => {
  const deps = req.deps;
  const id = Number(req.params.id);
  const enabled = req.body?.enabled === true;
  const existing = await deps.sensitiveLibraryRepo.findTermById({ id });
  if (!existing) return res.status(404).json({ ok: false, message: "term not found" });
  const updated = await deps.sensitiveLibraryRepo.toggleTermEnabled({ id, enabled });
  return res.json({ ok: true, item: updated });
});

router.get("/cooccurrence", async (req, res) => {
  const deps = req.deps;
  const { page, pageSize } = parsePaging(req);
  const payload = await deps.sensitiveLibraryRepo.listCooccurrences({
    page,
    pageSize,
    query: req.query.query,
    enabled: req.query.enabled,
  });
  return res.json({ ok: true, ...payload });
});

router.post("/cooccurrence", async (req, res) => {
  const deps = req.deps;
  const anchor = String(req.body?.anchor || "").trim();
  const companionsRaw = req.body?.companions;
  const level = normalizeLevel(req.body?.level);
  if (!anchor || !companionsRaw || !level) {
    return res.status(400).json({ ok: false, message: "anchor/companions/level are required" });
  }

  const created = await deps.sensitiveLibraryRepo.createCooccurrence({
    data: {
      anchor,
      companions: companionsRaw,
      slop: normalizeSlop(req.body?.slop),
      level,
      enabled: req.body?.enabled !== false,
    },
  });
  return res.json({ ok: true, item: created });
});

router.put("/cooccurrence/:id", async (req, res) => {
  const deps = req.deps;
  const id = Number(req.params.id);
  const existing = await deps.sensitiveLibraryRepo.findCooccurrenceById({ id });
  if (!existing) return res.status(404).json({ ok: false, message: "rule not found" });

  const anchor = String(req.body?.anchor ?? existing.anchor).trim();
  const companions = req.body?.companions ?? existing.companions;
  const level = normalizeLevel(req.body?.level ?? existing.level);
  if (!anchor || !companions || !level) {
    return res.status(400).json({ ok: false, message: "anchor/companions/level are required" });
  }

  const updated = await deps.sensitiveLibraryRepo.updateCooccurrence({
    id,
    data: {
      anchor,
      companions,
      slop: normalizeSlop(req.body?.slop ?? existing.slop),
      level,
      enabled: req.body?.enabled ?? existing.enabled,
    },
  });
  return res.json({ ok: true, item: updated });
});

router.patch("/cooccurrence/:id/enabled", async (req, res) => {
  const deps = req.deps;
  const id = Number(req.params.id);
  const enabled = req.body?.enabled === true;
  const existing = await deps.sensitiveLibraryRepo.findCooccurrenceById({ id });
  if (!existing) return res.status(404).json({ ok: false, message: "rule not found" });
  const updated = await deps.sensitiveLibraryRepo.toggleCooccurrenceEnabled({ id, enabled });
  return res.json({ ok: true, item: updated });
});

router.get("/releases", async (req, res) => {
  const deps = req.deps;
  const { page, pageSize } = parsePaging(req);
  const payload = await deps.sensitiveLibraryRepo.listReleases({ page, pageSize });
  return res.json({ ok: true, ...payload });
});

router.get("/releases/preview", async (req, res) => {
  const deps = req.deps;
  const nextConfigVersion = generateConfigVersion();
  const preview = await deps.sensitiveLibraryRepo.previewDiff({ nextConfigVersion });
  return res.json({ ok: true, ...preview });
});

router.get("/releases/active", async (req, res) => {
  const deps = req.deps;
  const active = await deps.sensitiveLibraryRepo.findActivePublishedRelease();
  return res.json({ ok: true, item: active });
});

router.post("/releases/draft", async (req, res) => {
  const deps = req.deps;
  const draft = await deps.sensitiveLibraryRepo.createDraftRelease();
  return res.json({ ok: true, item: draft });
});

router.get("/releases/:id", async (req, res) => {
  const deps = req.deps;
  const id = Number(req.params.id);
  const item = await deps.sensitiveLibraryRepo.findReleaseById({ id });
  if (!item) return res.status(404).json({ ok: false, message: "release not found" });
  return res.json({ ok: true, item });
});

router.post("/releases/:id/publish", async (req, res) => {
  const deps = req.deps;
  const id = Number(req.params.id);
  const configVersion = generateConfigVersion();
  try {
    const snapshot = await buildSnapshot(deps, req.user?.tenantId ?? null);
    const published = await deps.sensitiveLibraryRepo.publishDraftRelease({
      draftId: id,
      publishedById: req.user.id,
      configVersion,
      snapshot,
    });
    return res.json({ ok: true, item: published });
  } catch (error) {
    return handleRouteError(res, error, "publish failed");
  }
});

router.post("/releases/:id/activate", async (req, res) => {
  const deps = req.deps;
  const id = Number(req.params.id);
  try {
    const activated = await deps.sensitiveLibraryRepo.activateRelease({ id });
    return res.json({ ok: true, item: activated });
  } catch (error) {
    return handleRouteError(res, error, "activate failed");
  }
});

export default router;
