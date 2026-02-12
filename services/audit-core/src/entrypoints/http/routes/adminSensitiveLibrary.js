import express from "express";
import crypto from "crypto";
import { requireRoleAny } from "../middleware/auth.js";
import { validateDimensionReason } from "./riskDimensionValidation.js";
import { findGlobalConflictSamples } from "../../../application/use-cases/machineReview/listMutualExclusion.js";
import { generateRecommendedRuleFromElement } from '../../../application/use-cases/machineReview/generateRecommendedRuleFromElement.js';

const router = express.Router();

router.use(requireRoleAny(["ADMIN", "TENANT_ADMIN"]));



function requireAdminRole(req, res) {
  const role = String(req.user?.role || '').toUpperCase();
  if (!['ADMIN', 'TENANT_ADMIN'].includes(role)) {
    res.status(403).json({ ok: false, message: 'forbidden' });
    return false;
  }
  return true;
}

async function validateTaxonomyBindings(deps, tenantId, tagIds = [], groupIds = []) {
  const safeTagIds = Array.from(new Set((Array.isArray(tagIds) ? tagIds : []).map((id) => String(id)).filter(Boolean)));
  const safeGroupIds = Array.from(new Set((Array.isArray(groupIds) ? groupIds : []).map((id) => String(id)).filter(Boolean)));
  const [tags, groups] = await Promise.all([
    safeTagIds.length > 0 ? deps.prisma.sensitiveTag.findMany({ where: { tenantId, id: { in: safeTagIds }, status: 'ENABLED' }, select: { id: true } }) : [],
    safeGroupIds.length > 0 ? deps.prisma.sensitiveGroup.findMany({ where: { tenantId, id: { in: safeGroupIds }, status: 'ENABLED' }, select: { id: true } }) : [],
  ]);
  if (tags.length !== safeTagIds.length) {
    const err = new Error('invalid tagIds: must belong to tenant and be ENABLED');
    err.status = 400;
    throw err;
  }
  if (groups.length !== safeGroupIds.length) {
    const err = new Error('invalid groupIds: must belong to tenant and be ENABLED');
    err.status = 400;
    throw err;
  }
  return { tagIds: safeTagIds, groupIds: safeGroupIds };
}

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




function parseMultiLineText(value) {
  if (value == null) return [];
  const items = String(value)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return Array.from(new Set(items));
}

function parseAliasesText(value) {
  return parseMultiLineText(value);
}

function parseVariantsText(value) {
  return parseMultiLineText(value);
}

function parseSynonymsText(value) {
  return parseMultiLineText(value);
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


function collectPublishedListEntries(releases) {
  const rows = [];
  (Array.isArray(releases) ? releases : []).forEach((release) => {
    const groups = Array.isArray(release?.lists?.groups) ? release.lists.groups : [];
    const items = Array.isArray(release?.lists?.items) ? release.lists.items : [];
    const groupIndex = new Map(groups.map((group) => [Number(group.id), group]));
    items.forEach((item) => {
      const group = groupIndex.get(Number(item?.groupId));
      if (!group) return;
      rows.push({
        listId: group.id,
        listType: group.listType,
        matchKey: item?.matchValue,
      });
    });
  });
  return rows;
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


router.get('/taxonomy/tags', async (req, res) => {
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const { page, pageSize } = parsePaging(req);
  const payload = await req.deps.taxonomyRepo.listTags({ tenantId, page, pageSize, query: req.query.query, status: req.query.status });
  return res.json({ ok: true, ...payload });
});

router.post('/taxonomy/tags', async (req, res) => {
  if (!requireAdminRole(req, res)) return null;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ ok: false, message: 'name is required' });
  const item = await req.deps.taxonomyRepo.createTag({ tenantId, data: { name, key: req.body?.key ? String(req.body.key).trim() : null, category: req.body?.category ? String(req.body.category).trim() : null, description: req.body?.description ? String(req.body.description).trim() : null, status: req.body?.status || 'ENABLED', createdBy: req.user?.id || null } });
  return res.json({ ok: true, item });
});

router.patch('/taxonomy/tags/:id', async (req, res) => {
  if (!requireAdminRole(req, res)) return null;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const item = await req.deps.taxonomyRepo.updateTag({ tenantId, id: req.params.id, data: { name: req.body?.name, category: req.body?.category, description: req.body?.description, status: req.body?.status } });
  if (!item) return res.status(404).json({ ok: false, message: 'tag not found' });
  return res.json({ ok: true, item });
});

router.get('/taxonomy/tags/:id/usage', async (req, res) => {
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const tagId = String(req.params.id);
  const [t, e, th, c, rules] = await Promise.all([
    req.deps.prisma.sensitiveTermTag.count({ where: { tenantId, tagId } }),
    req.deps.prisma.sensitiveEntityTag.count({ where: { tenantId, tagId } }),
    req.deps.prisma.sensitiveThemeTag.count({ where: { tenantId, tagId } }),
    req.deps.prisma.sensitiveCooccurrenceTag.count({ where: { tenantId, tagId } }),
    req.deps.prisma.machineReviewRuleDraft.findMany({ where: { tenantId }, select: { id: true, payloadJson: true } }),
  ]);
  const referencedRulesCount = rules.filter((row) => {
    const p = row.payloadJson || {};
    return p?.tag === tagId || (Array.isArray(p?.tags) && p.tags.includes(tagId));
  }).length;
  return res.json({ ok: true, boundElementsCount: t + e + th + c, referencedRulesCount });
});

router.get('/taxonomy/groups', async (req, res) => {
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const { page, pageSize } = parsePaging(req);
  const payload = await req.deps.taxonomyRepo.listGroups({ tenantId, page, pageSize, query: req.query.query, status: req.query.status });
  return res.json({ ok: true, ...payload });
});

router.post('/taxonomy/groups', async (req, res) => {
  if (!requireAdminRole(req, res)) return null;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ ok: false, message: 'name is required' });
  const item = await req.deps.taxonomyRepo.createGroup({ tenantId, data: { name, description: req.body?.description ? String(req.body.description).trim() : null, status: req.body?.status || 'ENABLED', createdBy: req.user?.id || null } });
  return res.json({ ok: true, item });
});

router.patch('/taxonomy/groups/:id', async (req, res) => {
  if (!requireAdminRole(req, res)) return null;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const item = await req.deps.taxonomyRepo.updateGroup({ tenantId, id: req.params.id, data: { name: req.body?.name, description: req.body?.description, status: req.body?.status } });
  if (!item) return res.status(404).json({ ok: false, message: 'group not found' });
  return res.json({ ok: true, item });
});

router.get('/taxonomy/groups/:id/usage', async (req, res) => {
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const groupId = String(req.params.id);
  const [t, e, th, c, rules] = await Promise.all([
    req.deps.prisma.sensitiveTermGroup.count({ where: { tenantId, groupId } }),
    req.deps.prisma.sensitiveEntityGroup.count({ where: { tenantId, groupId } }),
    req.deps.prisma.sensitiveThemeGroup.count({ where: { tenantId, groupId } }),
    req.deps.prisma.sensitiveCooccurrenceGroup.count({ where: { tenantId, groupId } }),
    req.deps.prisma.machineReviewRuleDraft.findMany({ where: { tenantId }, select: { id: true, payloadJson: true } }),
  ]);
  const referencedRulesCount = rules.filter((row) => {
    const p = row.payloadJson || {};
    return p?.groupId === groupId || p?.collectionId === groupId;
  }).length;
  return res.json({ ok: true, boundElementsCount: t + e + th + c, referencedRulesCount });
});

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
  const dimension = String(req.body?.dimension || "").trim();
  const level = normalizeLevel(req.body?.level);
  const dimensionCheck = validateDimensionReason(req.body?.dimension, req.body?.reasonCode);
  if (!term || !dimension || !level) {
    return res.status(400).json({ ok: false, message: "term/dimension/level are required" });
  }
  if (!dimensionCheck.ok) {
    return res.status(400).json({ ok: false, message: dimensionCheck.message });
  }
  try {
    const bindings = await validateTaxonomyBindings(deps, tenantId, req.body?.tagIds || [], req.body?.groupIds || []);
    const created = await deps.sensitiveLibraryRepo.createTerm({
      tenantId,
      data: {
        term,
        language: normalizeLanguage(req.body?.language),
        aliases: parseAliasesText(req.body?.aliasesText),
        variants: parseVariantsText(req.body?.variantsText),
        synonyms: parseSynonymsText(req.body?.synonymsText),
        dimension: dimensionCheck.dimension,
        reasonCode: dimensionCheck.reasonCode,
        level,
        enabled: req.body?.enabled !== false,
        tagIds: bindings.tagIds,
        groupIds: bindings.groupIds,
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


router.post('/terms/:id/recommend-rule', async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const id = Number(req.params.id);
  const term = await deps.sensitiveLibraryRepo.findTermById({ tenantId, id });
  if (!term) return res.status(404).json({ ok: false, message: 'term not found' });

  let coverageCount = 0;
  const active = await deps.ruleBundleRepo?.findActive?.({ tenantId });
  if (active?.payloadJson?.rules) {
    const rules = Array.isArray(active.payloadJson.rules) ? active.payloadJson.rules : [];
    coverageCount = rules.filter((rule) => {
      const selector = rule?.selector || {};
      const query = selector?.query || {};
      if (selector?.selectorType === 'EXPLICIT_LIST') {
        return Array.isArray(selector.elementIds) && selector.elementIds.map(String).includes(String(term.id));
      }
      if (selector?.selectorType === 'TERM_QUERY') {
        if (query.dimension && String(query.dimension) !== String(term.dimension)) return false;
        if (query.level && String(query.level) !== String(term.level)) return false;
        return true;
      }
      return false;
    }).length;
  }

  const payload = await generateRecommendedRuleFromElement({
    deps,
    tenantId,
    userId: req?.user?.id || null,
    term,
    coverageCount,
  });
  if (payload?.error) return res.status(payload.status).json({ ok: false, message: payload.error });
  return res.json(payload);
});

router.put("/terms/:id", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const id = Number(req.params.id);
  const existing = await deps.sensitiveLibraryRepo.findTermById({ tenantId, id });
  if (!existing) return res.status(404).json({ ok: false, message: "term not found" });

  const term = String(req.body?.term ?? existing.term).trim();
  const dimension = String(req.body?.dimension ?? existing.dimension).trim();
  const level = normalizeLevel(req.body?.level ?? existing.level);
  const dimensionCheck = validateDimensionReason(
    req.body?.dimension ?? existing.dimension,
    req.body?.reasonCode ?? existing.reasonCode
  );
  if (!term || !dimension || !level) {
    return res.status(400).json({ ok: false, message: "term/dimension/level are required" });
  }
  if (!dimensionCheck.ok) {
    return res.status(400).json({ ok: false, message: dimensionCheck.message });
  }

  const bindings = await validateTaxonomyBindings(deps, tenantId, req.body?.tagIds || existing.tagIds || [], req.body?.groupIds || existing.groupIds || []);
  const updated = await deps.sensitiveLibraryRepo.updateTerm({
    tenantId,
    id,
    data: {
      term,
      language: normalizeLanguage(req.body?.language ?? existing.language),
      aliases: parseAliasesText(req.body?.aliasesText ?? (existing.aliases || []).join("\n")),
      variants: parseVariantsText(req.body?.variantsText ?? (existing.variants || []).join("\n")),
      synonyms: parseSynonymsText(req.body?.synonymsText ?? (existing.synonyms || []).join("\n")),
      dimension: dimensionCheck.dimension,
      reasonCode: dimensionCheck.reasonCode,
      level,
      enabled: req.body?.enabled ?? existing.enabled,
      tagIds: bindings.tagIds,
      groupIds: bindings.groupIds,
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
    const bindings = await validateTaxonomyBindings(deps, tenantId, req.body?.tagIds || [], req.body?.groupIds || []);
    const created = await deps.sensitiveLibraryRepo.createCooccurrence({
      tenantId,
      data: {
        anchor,
        companions: companionsRaw,
        slop: normalizeSlop(req.body?.slop),
        level,
        enabled: req.body?.enabled !== false,
        tagIds: bindings.tagIds,
        groupIds: bindings.groupIds,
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

  const bindings = await validateTaxonomyBindings(deps, tenantId, req.body?.tagIds || existing.tagIds || [], req.body?.groupIds || existing.groupIds || []);
  const updated = await deps.sensitiveLibraryRepo.updateCooccurrence({
    tenantId,
    id,
    data: {
      anchor,
      companions,
      slop: normalizeSlop(req.body?.slop ?? existing.slop),
      level,
      enabled: req.body?.enabled ?? existing.enabled,
      tagIds: bindings.tagIds,
      groupIds: bindings.groupIds,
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
    const bindings = await validateTaxonomyBindings(deps, tenantId, req.body?.tagIds || [], req.body?.groupIds || []);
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
        tagIds: bindings.tagIds,
        groupIds: bindings.groupIds,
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
    const bindings = await validateTaxonomyBindings(deps, tenantId, req.body?.tagIds || existing.tagIds || [], req.body?.groupIds || existing.groupIds || []);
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
      tagIds: bindings.tagIds,
      groupIds: bindings.groupIds,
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
    const bindings = await validateTaxonomyBindings(deps, tenantId, req.body?.tagIds || [], req.body?.groupIds || []);
    const created = await deps.sensitiveThemeRepo.createTheme({
      tenantId,
      createdBy: req.user?.id ?? null,
      data: {
        code,
        name,
        description: req.body?.description ?? null,
        aliases: parseAliasesText(req.body?.aliasesText),
        variants: parseVariantsText(req.body?.variantsText),
        synonyms: parseSynonymsText(req.body?.synonymsText),
        dimension: dimensionCheck.dimension,
        reasonCode: dimensionCheck.reasonCode,
        level,
        enabled: req.body?.enabled !== false,
        tagIds: bindings.tagIds,
        groupIds: bindings.groupIds,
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
    const bindings = await validateTaxonomyBindings(deps, tenantId, req.body?.tagIds || existing.tagIds || [], req.body?.groupIds || existing.groupIds || []);
    const updated = await deps.sensitiveThemeRepo.updateTheme({
      id,
      data: {
        code,
        name,
        description: req.body?.description ?? existing.description,
        aliases: parseAliasesText(req.body?.aliasesText ?? (existing.aliases || []).join("\n")),
        variants: parseVariantsText(req.body?.variantsText ?? (existing.variants || []).join("\n")),
        synonyms: parseSynonymsText(req.body?.synonymsText ?? (existing.synonyms || []).join("\n")),
        dimension: dimensionCheck.dimension,
        reasonCode: dimensionCheck.reasonCode,
        level,
        enabled: req.body?.enabled ?? existing.enabled,
      tagIds: bindings.tagIds,
      groupIds: bindings.groupIds,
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
  // Deprecated: RuleBundle is the only runtime config for machine review.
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
    const [draftEntries, publishedReleases] = await Promise.all([
      deps.sensitiveListRepo.listAllItemsForConflictCheck({ tenantId }),
      deps.sensitiveLibraryRepo.listPublishedReleases({ tenantId }),
    ]);
    const conflictSamples = findGlobalConflictSamples({
      draftEntries,
      publishedEntries: collectPublishedListEntries(publishedReleases),
    });
    if (conflictSamples.length > 0) {
      return res.status(409).json({
        ok: false,
        code: "LIST_MUTUAL_EXCLUSION_CONFLICT",
        message: "黑白名单存在冲突 ISBN，发布失败",
        conflictCount: conflictSamples.length,
        conflictSamples,
      });
    }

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
