import express from "express";
import crypto from "crypto";
import { requireRoleAny } from "../middleware/auth.js";

const router = express.Router();

router.use(requireRoleAny(["ADMIN", "TENANT_ADMIN"]));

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

function normalizeEntityType(type) {
  const raw = String(type || "").trim().toUpperCase();
  if (raw === "CONTRIBUTOR" || raw === "PUBLISHER") return raw;
  return null;
}

const DIMENSION_OPTIONS = [
  "领导人",
  "主权",
  "政治",
  "历史",
  "宗教",
  "暴恐",
  "色情",
  "低俗",
  "性别",
];

const REASON_CODE_OPTIONS = {
  领导人: ["提及", "评价", "影射"],
  主权: ["独立分裂", "领土归属", "地图边界", "主权叙事"],
  政治: ["政体制度", "意识形态", "政治立场", "政治组织"],
  历史: ["重大事件", "叙事方式", "因果关系", "评价定性"],
  宗教: ["信仰内容", "宗教组织", "政治化", "极端化"],
  暴恐: ["暴力行为", "恐怖组织", "煽动美化", "实操方法"],
  色情: ["性行为描写", "性暗示", "未成年人", "图片影像"],
  低俗: ["粗俗语言", "反社会价值", "自残自杀", "毒品成瘾"],
  性别: ["性别认同", "性少数议题", "相关运动", "价值主张"],
};

function validateDimensionReason(dimension, reasonCode) {
  const normalizedDimension = String(dimension || "").trim();
  if (!normalizedDimension || !DIMENSION_OPTIONS.includes(normalizedDimension)) {
    return {
      ok: false,
      message: `dimension must be one of: ${DIMENSION_OPTIONS.join(" / ")}`,
    };
  }
  const normalizedReason = reasonCode == null ? "" : String(reasonCode).trim();
  if (!normalizedReason) {
    return { ok: true, dimension: normalizedDimension, reasonCode: null };
  }
  if (normalizedReason === "通用") {
    return { ok: true, dimension: normalizedDimension, reasonCode: "通用" };
  }
  const allowed = REASON_CODE_OPTIONS[normalizedDimension] || [];
  if (!allowed.includes(normalizedReason)) {
    return {
      ok: false,
      message: `reasonCode must be one of: ${["通用", ...allowed].join(" / ")}`,
    };
  }
  return { ok: true, dimension: normalizedDimension, reasonCode: normalizedReason };
}

function parseAliasesText(value) {
  if (value == null) return [];
  const aliases = String(value)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return Array.from(new Set(aliases));
}

function requireTenantId(req, res) {
  const tenantId = req.user?.tenantId;
  if (tenantId == null) {
    res.status(400).json({ ok: false, message: "tenantId is required" });
    return null;
  }
  return Number(tenantId);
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
  const [terms, cooccurrences, lists, entities, themes] = await Promise.all([
    deps.sensitiveLibraryRepo.getEnabledTermsSnapshot({ tenantId }),
    deps.sensitiveLibraryRepo.getEnabledCooccurrenceSnapshot({ tenantId }),
    tenantId != null ? deps.sensitiveListRepo.getEnabledListSnapshot(tenantId) : { groups: [], items: [] },
    tenantId != null ? deps.sensitiveEntityRepo.getEnabledSnapshot({ tenantId }) : [],
    tenantId != null ? deps.sensitiveThemeRepo.getEnabledSnapshot({ tenantId }) : [],
  ]);
  return { terms, cooccurrences, lists, entities, themes };
}

function handleRouteError(res, error, fallbackMessage) {
  const status = Number(error?.status) || 500;
  const message = String(error?.message || fallbackMessage);
  return res.status(status).json({ ok: false, message });
}

function isUniqueConstraintError(error) {
  if (!error) return false;
  if (error.code === "P2002") return true;
  const message = String(error.message || "");
  return message.includes("Unique constraint") || message.includes("unique constraint");
}

router.get("/terms", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const { page, pageSize } = parsePaging(req);
  const payload = await deps.sensitiveLibraryRepo.listTerms({
    tenantId,
    page,
    pageSize,
    query: req.query.query,
    enabled: req.query.enabled,
    published: req.query.published,
  });
  return res.json({ ok: true, ...payload });
});

router.post("/terms", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const term = String(req.body?.term || "").trim();
  const category = String(req.body?.category || "").trim();
  const level = normalizeLevel(req.body?.level);
  const dimensionCheck = validateDimensionReason(req.body?.dimension, req.body?.reasonCode);
  if (!term || !category || !level) {
    return res.status(400).json({ ok: false, message: "term/category/level are required" });
  }
  if (!dimensionCheck.ok) {
    return res.status(400).json({ ok: false, message: dimensionCheck.message });
  }
  try {
    const created = await deps.sensitiveLibraryRepo.createTerm({
      tenantId,
      data: {
        term,
        language: normalizeLanguage(req.body?.language),
        category,
        dimension: dimensionCheck.dimension,
        reasonCode: dimensionCheck.reasonCode,
        level,
        enabled: req.body?.enabled !== false,
      },
    });
    return res.json({ ok: true, item: created });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return res.status(409).json({ ok: false, message: "该敏感词元素已存在" });
    }
    return handleRouteError(res, error, "failed to create term");
  }
});

router.put("/terms/:id", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const id = Number(req.params.id);
  const existing = await deps.sensitiveLibraryRepo.findTermById({ tenantId, id });
  if (!existing) return res.status(404).json({ ok: false, message: "term not found" });

  const term = String(req.body?.term ?? existing.term).trim();
  const category = String(req.body?.category ?? existing.category).trim();
  const level = normalizeLevel(req.body?.level ?? existing.level);
  const dimensionCheck = validateDimensionReason(
    req.body?.dimension ?? existing.dimension,
    req.body?.reasonCode ?? existing.reasonCode
  );
  if (!term || !category || !level) {
    return res.status(400).json({ ok: false, message: "term/category/level are required" });
  }
  if (!dimensionCheck.ok) {
    return res.status(400).json({ ok: false, message: dimensionCheck.message });
  }

  const updated = await deps.sensitiveLibraryRepo.updateTerm({
    tenantId,
    id,
    data: {
      term,
      language: normalizeLanguage(req.body?.language ?? existing.language),
      category,
      dimension: dimensionCheck.dimension,
      reasonCode: dimensionCheck.reasonCode,
      level,
      enabled: req.body?.enabled ?? existing.enabled,
    },
  });
  return res.json({ ok: true, item: updated });
});

router.patch("/terms/:id/enabled", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const id = Number(req.params.id);
  const enabled = req.body?.enabled === true;
  const existing = await deps.sensitiveLibraryRepo.findTermById({ tenantId, id });
  if (!existing) return res.status(404).json({ ok: false, message: "term not found" });
  const updated = await deps.sensitiveLibraryRepo.toggleTermEnabled({ tenantId, id, enabled });
  return res.json({ ok: true, item: updated });
});

router.get("/cooccurrence", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const { page, pageSize } = parsePaging(req);
  const payload = await deps.sensitiveLibraryRepo.listCooccurrences({
    tenantId,
    page,
    pageSize,
    query: req.query.query,
    enabled: req.query.enabled,
    published: req.query.published,
  });
  return res.json({ ok: true, ...payload });
});

router.post("/cooccurrence", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const anchor = String(req.body?.anchor || "").trim();
  const companionsRaw = req.body?.companions;
  const level = normalizeLevel(req.body?.level);
  if (!anchor || !companionsRaw || !level) {
    return res.status(400).json({ ok: false, message: "anchor/companions/level are required" });
  }
  try {
    const created = await deps.sensitiveLibraryRepo.createCooccurrence({
      tenantId,
      data: {
        anchor,
        companions: companionsRaw,
        slop: normalizeSlop(req.body?.slop),
        level,
        enabled: req.body?.enabled !== false,
      },
    });
    return res.json({ ok: true, item: created });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return res.status(409).json({ ok: false, message: "该组合要素元素已存在" });
    }
    return handleRouteError(res, error, "failed to create cooccurrence");
  }
});

router.put("/cooccurrence/:id", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const id = Number(req.params.id);
  const existing = await deps.sensitiveLibraryRepo.findCooccurrenceById({ tenantId, id });
  if (!existing) return res.status(404).json({ ok: false, message: "rule not found" });

  const anchor = String(req.body?.anchor ?? existing.anchor).trim();
  const companions = req.body?.companions ?? existing.companions;
  const level = normalizeLevel(req.body?.level ?? existing.level);
  if (!anchor || !companions || !level) {
    return res.status(400).json({ ok: false, message: "anchor/companions/level are required" });
  }

  const updated = await deps.sensitiveLibraryRepo.updateCooccurrence({
    tenantId,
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
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const id = Number(req.params.id);
  const enabled = req.body?.enabled === true;
  const existing = await deps.sensitiveLibraryRepo.findCooccurrenceById({ tenantId, id });
  if (!existing) return res.status(404).json({ ok: false, message: "rule not found" });
  const updated = await deps.sensitiveLibraryRepo.toggleCooccurrenceEnabled({ tenantId, id, enabled });
  return res.json({ ok: true, item: updated });
});

router.get("/entities", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const type = normalizeEntityType(req.query.type);
  if (!type) {
    return res.status(400).json({ ok: false, message: "type must be CONTRIBUTOR or PUBLISHER" });
  }
  try {
    const items = await deps.sensitiveEntityRepo.listEntities({
      tenantId,
      type,
      enabled: req.query.enabled,
      published: req.query.published,
    });
    return res.json({ ok: true, items });
  } catch (error) {
    return handleRouteError(res, error, "failed to load entities");
  }
});

router.post("/entities", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const type = normalizeEntityType(req.body?.type);
  const name = String(req.body?.name || "").trim();
  const level = normalizeLevel(req.body?.level);
  const dimensionCheck = validateDimensionReason(req.body?.dimension, req.body?.reasonCode);
  if (!type || !name || !level) {
    return res.status(400).json({ ok: false, message: "type/name/level are required" });
  }
  if (!dimensionCheck.ok) {
    return res.status(400).json({ ok: false, message: dimensionCheck.message });
  }
  try {
    const created = await deps.sensitiveEntityRepo.createEntity({
      tenantId,
      createdBy: req.user?.id ?? null,
      data: {
        type,
        name,
        aliases: parseAliasesText(req.body?.aliasesText),
        dimension: dimensionCheck.dimension,
        reasonCode: dimensionCheck.reasonCode,
        level,
        enabled: req.body?.enabled !== false,
      },
    });
    return res.json({ ok: true, item: created });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return res.status(409).json({ ok: false, message: "该敏感主体元素已存在" });
    }
    return handleRouteError(res, error, "failed to create entity");
  }
});

router.put("/entities/:id", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const id = Number(req.params.id);
  const existing = await deps.sensitiveEntityRepo.findById({ id });
  if (!existing || existing.tenantId !== tenantId) {
    return res.status(404).json({ ok: false, message: "entity not found" });
  }
  const type = normalizeEntityType(req.body?.type ?? existing.type);
  const name = String(req.body?.name ?? existing.name).trim();
  const level = normalizeLevel(req.body?.level ?? existing.level);
  const dimensionCheck = validateDimensionReason(
    req.body?.dimension ?? existing.dimension,
    req.body?.reasonCode ?? existing.reasonCode
  );
  if (!type || !name || !level) {
    return res.status(400).json({ ok: false, message: "type/name/level are required" });
  }
  if (!dimensionCheck.ok) {
    return res.status(400).json({ ok: false, message: dimensionCheck.message });
  }
  try {
    const updated = await deps.sensitiveEntityRepo.updateEntity({
      id,
      data: {
        type,
        name,
        aliases: parseAliasesText(req.body?.aliasesText ?? existing.aliases.join("\n")),
        dimension: dimensionCheck.dimension,
        reasonCode: dimensionCheck.reasonCode,
        level,
        enabled: req.body?.enabled ?? existing.enabled,
      },
    });
    return res.json({ ok: true, item: updated });
  } catch (error) {
    return handleRouteError(res, error, "failed to update entity");
  }
});

router.patch("/entities/:id/enabled", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const id = Number(req.params.id);
  const existing = await deps.sensitiveEntityRepo.findById({ id });
  if (!existing || existing.tenantId !== tenantId) {
    return res.status(404).json({ ok: false, message: "entity not found" });
  }
  const enabled = req.body?.enabled === true;
  const updated = await deps.sensitiveEntityRepo.toggleEnabled({ id, enabled });
  return res.json({ ok: true, item: updated });
});

router.get("/themes", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  try {
    const items = await deps.sensitiveThemeRepo.listThemes({
      tenantId,
      enabled: req.query.enabled,
      published: req.query.published,
    });
    return res.json({ ok: true, items });
  } catch (error) {
    return handleRouteError(res, error, "failed to load themes");
  }
});

router.post("/themes", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const code = String(req.body?.code || "").trim();
  const name = String(req.body?.name || "").trim();
  const level = normalizeLevel(req.body?.level);
  const dimensionCheck = validateDimensionReason(req.body?.dimension, req.body?.reasonCode);
  if (!code || !name || !level) {
    return res.status(400).json({ ok: false, message: "code/name/level are required" });
  }
  if (!dimensionCheck.ok) {
    return res.status(400).json({ ok: false, message: dimensionCheck.message });
  }
  try {
    const created = await deps.sensitiveThemeRepo.createTheme({
      tenantId,
      createdBy: req.user?.id ?? null,
      data: {
        code,
        name,
        description: req.body?.description ?? null,
        dimension: dimensionCheck.dimension,
        reasonCode: dimensionCheck.reasonCode,
        level,
        enabled: req.body?.enabled !== false,
      },
    });
    return res.json({ ok: true, item: created });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return res.status(409).json({ ok: false, message: "该敏感主题元素已存在" });
    }
    return handleRouteError(res, error, "failed to create theme");
  }
});

router.put("/themes/:id", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const id = Number(req.params.id);
  const existing = await deps.sensitiveThemeRepo.findById({ id });
  if (!existing || existing.tenantId !== tenantId) {
    return res.status(404).json({ ok: false, message: "theme not found" });
  }
  const code = String(req.body?.code ?? existing.code).trim();
  const name = String(req.body?.name ?? existing.name).trim();
  const level = normalizeLevel(req.body?.level ?? existing.level);
  const dimensionCheck = validateDimensionReason(
    req.body?.dimension ?? existing.dimension,
    req.body?.reasonCode ?? existing.reasonCode
  );
  if (!code || !name || !level) {
    return res.status(400).json({ ok: false, message: "code/name/level are required" });
  }
  if (!dimensionCheck.ok) {
    return res.status(400).json({ ok: false, message: dimensionCheck.message });
  }
  try {
    const updated = await deps.sensitiveThemeRepo.updateTheme({
      id,
      data: {
        code,
        name,
        description: req.body?.description ?? existing.description,
        dimension: dimensionCheck.dimension,
        reasonCode: dimensionCheck.reasonCode,
        level,
        enabled: req.body?.enabled ?? existing.enabled,
      },
    });
    return res.json({ ok: true, item: updated });
  } catch (error) {
    return handleRouteError(res, error, "failed to update theme");
  }
});

router.patch("/themes/:id/enabled", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const id = Number(req.params.id);
  const existing = await deps.sensitiveThemeRepo.findById({ id });
  if (!existing || existing.tenantId !== tenantId) {
    return res.status(404).json({ ok: false, message: "theme not found" });
  }
  const enabled = req.body?.enabled === true;
  const updated = await deps.sensitiveThemeRepo.toggleEnabled({ id, enabled });
  return res.json({ ok: true, item: updated });
});

router.get("/releases", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const { page, pageSize } = parsePaging(req);
  const payload = await deps.sensitiveLibraryRepo.listReleases({ tenantId, page, pageSize });
  return res.json({ ok: true, ...payload });
});

router.get("/releases/preview", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const nextConfigVersion = generateConfigVersion();
  const preview = await deps.sensitiveLibraryRepo.previewDiff({
    nextConfigVersion,
    tenantId,
  });
  return res.json({ ok: true, ...preview });
});

router.get("/releases/active", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const active = await deps.sensitiveLibraryRepo.findActivePublishedRelease({ tenantId });
  return res.json({ ok: true, item: active });
});

router.post("/releases/draft", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const draft = await deps.sensitiveLibraryRepo.createDraftRelease({ tenantId });
  return res.json({ ok: true, item: draft });
});

router.get("/releases/:id", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const id = Number(req.params.id);
  const item = await deps.sensitiveLibraryRepo.findReleaseById({ tenantId, id });
  if (!item) return res.status(404).json({ ok: false, message: "release not found" });
  return res.json({ ok: true, item });
});

router.post("/releases/:id/publish", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const id = Number(req.params.id);
  const configVersion = generateConfigVersion();
  try {
    const snapshot = await buildSnapshot(deps, tenantId);
    const published = await deps.sensitiveLibraryRepo.publishDraftRelease({
      tenantId,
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
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const id = Number(req.params.id);
  try {
    const activated = await deps.sensitiveLibraryRepo.activateRelease({ tenantId, id });
    return res.json({ ok: true, item: activated });
  } catch (error) {
    return handleRouteError(res, error, "activate failed");
  }
});

router.post("/releases/:id/deactivate", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const id = Number(req.params.id);
  try {
    const deactivated = await deps.sensitiveLibraryRepo.deactivateRelease({ tenantId, id });
    return res.json({ ok: true, item: deactivated });
  } catch (error) {
    return handleRouteError(res, error, "deactivate failed");
  }
});

router.delete("/releases/:id", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const id = Number(req.params.id);
  try {
    const deleted = await deps.sensitiveLibraryRepo.deleteDraftRelease({ tenantId, id });
    return res.json({ ok: true, item: deleted });
  } catch (error) {
    return handleRouteError(res, error, "delete failed");
  }
});

export default router;
