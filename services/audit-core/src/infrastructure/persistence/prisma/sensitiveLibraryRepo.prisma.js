function parseJsonArray(raw) {
  if (!raw || typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_error) {
    return [];
  }
}

function parseJsonObject(raw) {
  if (!raw || typeof raw !== "string") return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch (_error) {
    return null;
  }
}

function normalizeStringList(values) {
  if (values == null || values === "") return [];
  const list = Array.isArray(values) ? values : [values];
  const normalized = list
    .flatMap((item) => String(item || "").split(/\r?\n|,/))
    .map((item) => item.trim())
    .filter(Boolean);
  return Array.from(new Set(normalized));
}


function normalizeCompanions(input) {
  if (Array.isArray(input)) {
    return input.map((item) => String(item || "").trim()).filter(Boolean);
  }
  if (typeof input !== "string") return [];
  return input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function toCooccurrenceDto(row, bindings = null) {
  return {
    id: row.id,
    tenantId: row.tenantId,
    anchor: row.anchor,
    companions: parseJsonArray(row.companionsJson),
    slop: row.slop,
    level: row.level,
    enabled: row.enabled,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    tagIds: bindings?.tagIds || [],
    groupIds: bindings?.groupIds || [],
  };
}

function toTermDto(row, bindings = null) {
  return {
    id: row.id,
    tenantId: row.tenantId,
    term: row.term,
    language: row.language,
    aliases: normalizeStringList(parseJsonArray(row.aliasesJson)),
    variants: normalizeStringList(parseJsonArray(row.variantsJson)),
    synonyms: normalizeStringList(parseJsonArray(row.synonymsJson)),
    dimension: row.dimension,
    reasonCode: row.reasonCode,
    level: row.level,
    enabled: row.enabled,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    tagIds: bindings?.tagIds || [],
    groupIds: bindings?.groupIds || [],
  };
}



async function loadTermBindingsMap(prisma, tenantId, termIds = []) {
  const ids = Array.from(new Set((Array.isArray(termIds) ? termIds : []).map((id) => Number(id)).filter(Number.isFinite)));
  if (ids.length === 0) return new Map();
  const [tags, groups] = await Promise.all([
    prisma.sensitiveTermTag.findMany({ where: { tenantId: Number(tenantId), termId: { in: ids } }, select: { termId: true, tagId: true } }),
    prisma.sensitiveTermGroup.findMany({ where: { tenantId: Number(tenantId), termId: { in: ids } }, select: { termId: true, groupId: true } }),
  ]);
  const map = new Map();
  ids.forEach((id) => map.set(id, { tagIds: [], groupIds: [] }));
  tags.forEach((row) => map.get(row.termId)?.tagIds.push(String(row.tagId)));
  groups.forEach((row) => map.get(row.termId)?.groupIds.push(String(row.groupId)));
  return map;
}

async function replaceTermBindings(prisma, { tenantId, termId, tagIds = [], groupIds = [] }) {
  const safeTagIds = Array.from(new Set((Array.isArray(tagIds) ? tagIds : []).map((id) => String(id)).filter(Boolean)));
  const safeGroupIds = Array.from(new Set((Array.isArray(groupIds) ? groupIds : []).map((id) => String(id)).filter(Boolean)));
  await prisma.$transaction(async (tx) => {
    await tx.sensitiveTermTag.deleteMany({ where: { tenantId: Number(tenantId), termId: Number(termId) } });
    await tx.sensitiveTermGroup.deleteMany({ where: { tenantId: Number(tenantId), termId: Number(termId) } });
    if (safeTagIds.length > 0) {
      await tx.sensitiveTermTag.createMany({ data: safeTagIds.map((tagId) => ({ tenantId: Number(tenantId), termId: Number(termId), tagId })) });
    }
    if (safeGroupIds.length > 0) {
      await tx.sensitiveTermGroup.createMany({ data: safeGroupIds.map((groupId) => ({ tenantId: Number(tenantId), termId: Number(termId), groupId })) });
    }
  });
}


async function loadCooccurrenceBindingsMap(prisma, tenantId, cooccurrenceIds = []) {
  const ids = Array.from(new Set((Array.isArray(cooccurrenceIds) ? cooccurrenceIds : []).map((id) => Number(id)).filter(Number.isFinite)));
  if (ids.length === 0) return new Map();
  const [tags, groups] = await Promise.all([
    prisma.sensitiveCooccurrenceTag.findMany({ where: { tenantId: Number(tenantId), cooccurrenceId: { in: ids } }, select: { cooccurrenceId: true, tagId: true } }),
    prisma.sensitiveCooccurrenceGroup.findMany({ where: { tenantId: Number(tenantId), cooccurrenceId: { in: ids } }, select: { cooccurrenceId: true, groupId: true } }),
  ]);
  const map = new Map();
  ids.forEach((id) => map.set(id, { tagIds: [], groupIds: [] }));
  tags.forEach((row) => map.get(row.cooccurrenceId)?.tagIds.push(String(row.tagId)));
  groups.forEach((row) => map.get(row.cooccurrenceId)?.groupIds.push(String(row.groupId)));
  return map;
}

async function replaceCooccurrenceBindings(prisma, { tenantId, cooccurrenceId, tagIds = [], groupIds = [] }) {
  const safeTagIds = Array.from(new Set((Array.isArray(tagIds) ? tagIds : []).map((id) => String(id)).filter(Boolean)));
  const safeGroupIds = Array.from(new Set((Array.isArray(groupIds) ? groupIds : []).map((id) => String(id)).filter(Boolean)));
  await prisma.$transaction(async (tx) => {
    await tx.sensitiveCooccurrenceTag.deleteMany({ where: { tenantId: Number(tenantId), cooccurrenceId: Number(cooccurrenceId) } });
    await tx.sensitiveCooccurrenceGroup.deleteMany({ where: { tenantId: Number(tenantId), cooccurrenceId: Number(cooccurrenceId) } });
    if (safeTagIds.length > 0) {
      await tx.sensitiveCooccurrenceTag.createMany({ data: safeTagIds.map((tagId) => ({ tenantId: Number(tenantId), cooccurrenceId: Number(cooccurrenceId), tagId })) });
    }
    if (safeGroupIds.length > 0) {
      await tx.sensitiveCooccurrenceGroup.createMany({ data: safeGroupIds.map((groupId) => ({ tenantId: Number(tenantId), cooccurrenceId: Number(cooccurrenceId), groupId })) });
    }
  });
}

function toReleaseDto(row) {
  const terms = parseJsonArray(row.termsJson);
  const cooccurrences = parseJsonArray(row.cooccurrencesJson);
  const lists = parseJsonObject(row.listsJson) || { groups: [], items: [] };
  const entities = parseJsonArray(row.entitiesJson);
  const themes = parseJsonArray(row.themesJson);
  return {
    id: row.id,
    tenantId: row.tenantId,
    status: row.status,
    isActive: row.isActive,
    configVersion: row.configVersion,
    terms,
    cooccurrences,
    lists,
    entities,
    themes,
    publishedAt: row.publishedAt,
    publishedById: row.publishedById,
    publishedByName: row.publishedBy?.displayName || row.publishedBy?.username || null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function buildTermWhere({ tenantId, query, enabled } = {}) {
  const where = {};
  if (tenantId != null) where.tenantId = Number(tenantId);
  if (query) {
    where.term = { contains: String(query) };
  }
  if (enabled === "true" || enabled === true) where.enabled = true;
  if (enabled === "false" || enabled === false) where.enabled = false;
  return where;
}

function buildCooccurrenceWhere({ tenantId, query, enabled } = {}) {
  const where = {};
  if (tenantId != null) where.tenantId = Number(tenantId);
  if (query) {
    where.anchor = { contains: String(query) };
  }
  if (enabled === "true" || enabled === true) where.enabled = true;
  if (enabled === "false" || enabled === false) where.enabled = false;
  return where;
}

function canonicalTermKey(item) {
  const term = String(item?.term || "").trim().toLowerCase();
  const aliases = normalizeStringList(item?.aliases).map((v) => v.toLowerCase());
  const variants = normalizeStringList(item?.variants).map((v) => v.toLowerCase());
  const synonyms = normalizeStringList(item?.synonyms).map((v) => v.toLowerCase());
  return [term, ...aliases, ...variants, ...synonyms].filter(Boolean).join("||");
}

function canonicalCooccurrenceKeys(rule) {
  const anchor = String(rule?.anchor || "").trim().toLowerCase();
  const slop = Number.isFinite(Number(rule?.slop)) ? Number(rule.slop) : 60;
  const companions = Array.isArray(rule?.companions) ? rule.companions : [];
  return companions
    .map((companion) => String(companion || "").trim().toLowerCase())
    .filter(Boolean)
    .map((companion) => `${anchor}::${companion}::${slop}`);
}

function canonicalEntityKeys(entity) {
  const type = String(entity?.type || "").trim().toLowerCase();
  const name = String(entity?.name || "").trim().toLowerCase();
  if (!type || !name) return [];
  const aliases = Array.isArray(entity?.aliases) ? entity.aliases : [];
  const aliasKeys = aliases
    .map((alias) => String(alias || "").trim().toLowerCase())
    .filter(Boolean)
    .map((alias) => `${type}::alias::${alias}`);
  return [`${type}::${name}`, ...aliasKeys];
}

function canonicalThemeKeys(theme) {
  const code = String(theme?.code || "").trim().toLowerCase();
  const name = String(theme?.name || "").trim().toLowerCase();
  const aliases = normalizeStringList(theme?.aliases).map((v) => v.toLowerCase());
  const variants = normalizeStringList(theme?.variants).map((v) => v.toLowerCase());
  const synonyms = normalizeStringList(theme?.synonyms).map((v) => v.toLowerCase());
  const keys = [];
  if (code) keys.push(`code::${code}`);
  if (name) keys.push(`name::${name}`);
  aliases.forEach((value) => keys.push(`alias::${value}`));
  variants.forEach((value) => keys.push(`variant::${value}`));
  synonyms.forEach((value) => keys.push(`synonym::${value}`));
  return keys;
}


function normalizeStringArray(value) {
  if (value == null) return [];
  const list = Array.isArray(value) ? value : [value];
  const normalized = list
    .flatMap((item) => String(item || "").split(","))
    .map((item) => item.trim())
    .filter(Boolean);
  return Array.from(new Set(normalized));
}

function normalizeBooleanFilter(value) {
  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;
  return null;
}

function requireTenantId(tenantId) {
  const parsed = Number(tenantId);
  if (!Number.isFinite(parsed)) {
    const error = new Error("tenantId is required");
    error.status = 400;
    throw error;
  }
  return parsed;
}

function buildRuleAliases(rule, ruleType) {
  const aliases = new Set();
  const add = (value) => {
    if (value == null) return;
    const normalized = String(value).trim();
    if (normalized) aliases.add(normalized);
  };
  add(rule?.ruleId);
  add(rule?.id);
  if (ruleType === "TERM") {
    add(rule?.term);
  }
  if (ruleType === "COOCCURRENCE") {
    add(rule?.anchor);
  }
  if (ruleType === "ENTITY") {
    add(`ENTITY_${rule?.id}`);
    add(rule?.name);
  }
  if (ruleType === "THEME") {
    add(`THEME_${rule?.id}`);
    add(rule?.code);
    add(rule?.name);
  }
  return aliases;
}

function indexCurrentRules({ terms = [], cooccurrences = [], entities = [], themes = [] } = {}) {
  const index = new Map();
  const addRule = (ruleType, rule) => {
    const aliases = buildRuleAliases(rule, ruleType);
    aliases.forEach((alias) => {
      const existing = index.get(alias);
      if (!existing || existing.enabled === false) {
        index.set(alias, { ruleType, enabled: rule?.enabled !== false });
      }
    });
  };
  terms.forEach((rule) => addRule("TERM", rule));
  cooccurrences.forEach((rule) => addRule("COOCCURRENCE", rule));
  entities.forEach((rule) => addRule("ENTITY", rule));
  themes.forEach((rule) => addRule("THEME", rule));
  return index;
}


function guessRuleTypeFromRuleId(ruleId) {
  const raw = String(ruleId || "").toUpperCase();
  if (raw.startsWith("LIST_GROUP_")) return "LIST";
  if (raw.startsWith("ENTITY_")) return "ENTITY";
  if (raw.startsWith("THEME_")) return "THEME";
  if (raw.startsWith("COO") || raw.startsWith("COOCCURRENCE")) return "COOCCURRENCE";
  return "TERM";
}

function parseListGroupId(ruleId) {
  const raw = String(ruleId || "").trim().toUpperCase();
  if (!raw.startsWith("LIST_GROUP_")) return null;
  const idPart = raw.slice("LIST_GROUP_".length);
  const parsed = Number.parseInt(idPart, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function buildListRuleAliases(ruleId, groupId) {
  const aliases = new Set();
  const add = (value) => {
    if (value == null) return;
    const normalized = String(value).trim();
    if (normalized) aliases.add(normalized);
  };
  add(ruleId);
  add(groupId);
  if (groupId != null) add(`LIST_GROUP_${groupId}`);
  return aliases;
}

function resolveDeprecatedMeta(activeRelease) {
  if (!activeRelease) return { deprecatedAt: null, deprecatedBy: null };
  const deprecatedBy = activeRelease.publishedBy?.displayName || activeRelease.publishedBy?.username || null;
  return {
    deprecatedAt: activeRelease.publishedAt || null,
    deprecatedBy,
  };
}

function createMetaItem({
  ruleId,
  ruleType,
  release,
  status,
  deprecatedMeta,
  deprecatedAtOverride = null,
  deprecatedByOverride = null,
}) {
  return {
    ruleId,
    ruleType,
    configVersion: release?.configVersion || null,
    publishedAt: release?.publishedAt || null,
    status,
    deprecatedAt: status === "DEPRECATED" ? deprecatedAtOverride || deprecatedMeta.deprecatedAt : null,
    deprecatedBy: status === "DEPRECATED" ? deprecatedByOverride || deprecatedMeta.deprecatedBy : null,
  };
}

function diffKeySummary(currentKeys, activeKeys) {
  const activeSet = new Set(activeKeys);
  const currentSet = new Set(currentKeys);
  let added = 0;
  let removed = 0;
  currentSet.forEach((key) => {
    if (!activeSet.has(key)) added += 1;
  });
  activeSet.forEach((key) => {
    if (!currentSet.has(key)) removed += 1;
  });
  return { added, removed, changed: added + removed };
}

export function createSensitiveLibraryRepo(prisma) {
  return {
    async listTerms({ tenantId, page, pageSize, query, enabled, published }) {
      const safeTenantId = requireTenantId(tenantId);
      const safePageSize = Math.min(100, Math.max(1, Number(pageSize) || 20));
      const safePage = Math.max(1, Number(page) || 1);
      const skip = (safePage - 1) * safePageSize;
      const where = buildTermWhere({ tenantId: safeTenantId, query, enabled });
      const publishedFilter = normalizeBooleanFilter(published);
      if (publishedFilter != null) {
        const active = await prisma.sensitiveLibraryRelease.findFirst({
          where: { status: "PUBLISHED", isActive: true, tenantId: safeTenantId },
        });
        const activeTerms = active ? parseJsonArray(active.termsJson) : [];
        const activeIds = activeTerms.map((item) => Number(item?.id)).filter(Number.isFinite);
        where.id = publishedFilter ? { in: activeIds } : { notIn: activeIds };
      }
      const [total, items] = await prisma.$transaction([
        prisma.sensitiveLibraryTerm.count({ where }),
        prisma.sensitiveLibraryTerm.findMany({
          where,
          orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
          skip,
          take: safePageSize,
        }),
      ]);
      return {
        total,
        page: safePage,
        pageSize: safePageSize,
        items: items.map(toTermDto),
      };
    },

    async createTerm({ tenantId, data }) {
      const safeTenantId = requireTenantId(tenantId);
      const created = await prisma.sensitiveLibraryTerm.create({
        data: {
          tenantId: safeTenantId,
          term: data.term,
          language: data.language,
          aliasesJson: JSON.stringify(normalizeStringList(data.aliases)),
          variantsJson: JSON.stringify(normalizeStringList(data.variants)),
          synonymsJson: JSON.stringify(normalizeStringList(data.synonyms)),
          dimension: data.dimension,
          reasonCode: data.reasonCode,
          level: data.level,
          enabled: data.enabled,
        },
      });
      await replaceTermBindings(prisma, { tenantId: safeTenantId, termId: created.id, tagIds: data?.tagIds || [], groupIds: data?.groupIds || [] });
      const bound = (await loadTermBindingsMap(prisma, safeTenantId, [created.id])).get(created.id);
      return toTermDto(created, bound);
    },

    async updateTerm({ tenantId, id, data }) {
      const safeTenantId = requireTenantId(tenantId);
      const existing = await prisma.sensitiveLibraryTerm.findFirst({
        where: { id: Number(id), tenantId: safeTenantId },
      });
      if (!existing) {
        const error = new Error("term not found");
        error.status = 404;
        throw error;
      }
      const updated = await prisma.sensitiveLibraryTerm.update({
        where: { id: Number(id) },
        data: {
          ...data,
          aliasesJson: data?.aliases === undefined ? undefined : JSON.stringify(normalizeStringList(data.aliases)),
          variantsJson: data?.variants === undefined ? undefined : JSON.stringify(normalizeStringList(data.variants)),
          synonymsJson: data?.synonyms === undefined ? undefined : JSON.stringify(normalizeStringList(data.synonyms)),
        },
      });
      await replaceTermBindings(prisma, { tenantId: safeTenantId, termId: updated.id, tagIds: data?.tagIds || [], groupIds: data?.groupIds || [] });
      const bound = (await loadTermBindingsMap(prisma, safeTenantId, [updated.id])).get(updated.id);
      return toTermDto(updated, bound);
    },

    async findTermById({ tenantId, id }) {
      const safeTenantId = requireTenantId(tenantId);
      const row = await prisma.sensitiveLibraryTerm.findFirst({
        where: { id: Number(id), tenantId: safeTenantId },
      });
      if (!row) return null;
      const bound = (await loadTermBindingsMap(prisma, safeTenantId, [row.id])).get(row.id);
      return toTermDto(row, bound);
    },

    async toggleTermEnabled({ tenantId, id, enabled }) {
      const safeTenantId = requireTenantId(tenantId);
      const existing = await prisma.sensitiveLibraryTerm.findFirst({
        where: { id: Number(id), tenantId: safeTenantId },
      });
      if (!existing) {
        const error = new Error("term not found");
        error.status = 404;
        throw error;
      }
      const updated = await prisma.sensitiveLibraryTerm.update({
        where: { id: Number(id) },
        data: { enabled: Boolean(enabled) },
      });
      const bound = (await loadTermBindingsMap(prisma, safeTenantId, [updated.id])).get(updated.id);
      return toTermDto(updated, bound);
    },

    async listCooccurrences({ tenantId, page, pageSize, query, enabled, published }) {
      const safeTenantId = requireTenantId(tenantId);
      const safePageSize = Math.min(100, Math.max(1, Number(pageSize) || 20));
      const safePage = Math.max(1, Number(page) || 1);
      const skip = (safePage - 1) * safePageSize;
      const where = buildCooccurrenceWhere({ tenantId: safeTenantId, query, enabled });
      const publishedFilter = normalizeBooleanFilter(published);
      if (publishedFilter != null) {
        const active = await prisma.sensitiveLibraryRelease.findFirst({
          where: { status: "PUBLISHED", isActive: true, tenantId: safeTenantId },
        });
        const activeCooccurrences = active ? parseJsonArray(active.cooccurrencesJson) : [];
        const activeIds = activeCooccurrences.map((item) => Number(item?.id)).filter(Number.isFinite);
        where.id = publishedFilter ? { in: activeIds } : { notIn: activeIds };
      }
      const [total, items] = await prisma.$transaction([
        prisma.sensitiveLibraryCooccurrence.count({ where }),
        prisma.sensitiveLibraryCooccurrence.findMany({
          where,
          orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
          skip,
          take: safePageSize,
        }),
      ]);
      const bindingMap = await loadCooccurrenceBindingsMap(prisma, safeTenantId, items.map((item) => item.id));
      return {
        total,
        page: safePage,
        pageSize: safePageSize,
        items: items.map((item) => toCooccurrenceDto(item, bindingMap.get(item.id))),
      };
    },

    async createCooccurrence({ tenantId, data }) {
      const safeTenantId = requireTenantId(tenantId);
      const companions = normalizeCompanions(data.companions);
      const created = await prisma.sensitiveLibraryCooccurrence.create({
        data: {
          tenantId: safeTenantId,
          anchor: data.anchor,
          companionsJson: JSON.stringify(companions),
          slop: data.slop,
          level: data.level,
          enabled: data.enabled,
        },
      });
      await replaceCooccurrenceBindings(prisma, { tenantId: safeTenantId, cooccurrenceId: created.id, tagIds: data?.tagIds || [], groupIds: data?.groupIds || [] });
      const bound = (await loadCooccurrenceBindingsMap(prisma, safeTenantId, [created.id])).get(created.id);
      return toCooccurrenceDto(created, bound);
    },

    async updateCooccurrence({ tenantId, id, data }) {
      const safeTenantId = requireTenantId(tenantId);
      const existing = await prisma.sensitiveLibraryCooccurrence.findFirst({
        where: { id: Number(id), tenantId: safeTenantId },
      });
      if (!existing) {
        const error = new Error("rule not found");
        error.status = 404;
        throw error;
      }
      const companions = normalizeCompanions(data.companions);
      const updated = await prisma.sensitiveLibraryCooccurrence.update({
        where: { id: Number(id) },
        data: {
          anchor: data.anchor,
          companionsJson: JSON.stringify(companions),
          slop: data.slop,
          level: data.level,
          enabled: data.enabled,
        },
      });
      await replaceCooccurrenceBindings(prisma, { tenantId: safeTenantId, cooccurrenceId: updated.id, tagIds: data?.tagIds || [], groupIds: data?.groupIds || [] });
      const bound = (await loadCooccurrenceBindingsMap(prisma, safeTenantId, [updated.id])).get(updated.id);
      return toCooccurrenceDto(updated, bound);
    },

    async findCooccurrenceById({ tenantId, id }) {
      const safeTenantId = requireTenantId(tenantId);
      const row = await prisma.sensitiveLibraryCooccurrence.findFirst({
        where: { id: Number(id), tenantId: safeTenantId },
      });
      if (!row) return null;
      const bound = (await loadCooccurrenceBindingsMap(prisma, safeTenantId, [row.id])).get(row.id);
      return toCooccurrenceDto(row, bound);
    },

    async toggleCooccurrenceEnabled({ tenantId, id, enabled }) {
      const safeTenantId = requireTenantId(tenantId);
      const existing = await prisma.sensitiveLibraryCooccurrence.findFirst({
        where: { id: Number(id), tenantId: safeTenantId },
      });
      if (!existing) {
        const error = new Error("rule not found");
        error.status = 404;
        throw error;
      }
      const updated = await prisma.sensitiveLibraryCooccurrence.update({
        where: { id: Number(id) },
        data: { enabled: Boolean(enabled) },
      });
      const bound = (await loadCooccurrenceBindingsMap(prisma, safeTenantId, [updated.id])).get(updated.id);
      return toCooccurrenceDto(updated, bound);
    },

    async listReleases({ tenantId, page, pageSize }) {
      const safeTenantId = requireTenantId(tenantId);
      const safePageSize = Math.min(50, Math.max(1, Number(pageSize) || 10));
      const safePage = Math.max(1, Number(page) || 1);
      const skip = (safePage - 1) * safePageSize;
      const [total, items] = await prisma.$transaction([
        prisma.sensitiveLibraryRelease.count({
          where: { tenantId: safeTenantId },
        }),
        prisma.sensitiveLibraryRelease.findMany({
          where: { tenantId: safeTenantId },
          include: { publishedBy: true },
          orderBy: [{ isActive: "desc" }, { publishedAt: "desc" }, { id: "desc" }],
          skip,
          take: safePageSize,
        }),
      ]);
      return {
        total,
        page: safePage,
        pageSize: safePageSize,
        items: items.map(toReleaseDto),
      };
    },

    async createDraftRelease({ tenantId }) {
      const safeTenantId = requireTenantId(tenantId);
      const created = await prisma.sensitiveLibraryRelease.create({
        data: { status: "DRAFT", isActive: false, tenantId: safeTenantId },
        include: { publishedBy: true },
      });
      return toReleaseDto(created);
    },

    async findReleaseById({ tenantId, id }) {
      const safeTenantId = requireTenantId(tenantId);
      const row = await prisma.sensitiveLibraryRelease.findFirst({
        where: { id: Number(id), tenantId: safeTenantId },
        include: { publishedBy: true },
      });
      return row ? toReleaseDto(row) : null;
    },

    async findActivePublishedRelease({ tenantId }) {
      const safeTenantId = requireTenantId(tenantId);
      const row = await prisma.sensitiveLibraryRelease.findFirst({
        where: { status: "PUBLISHED", isActive: true, tenantId: safeTenantId },
        include: { publishedBy: true },
        orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      });
      return row ? toReleaseDto(row) : null;
    },

    async listPublishedReleases({ tenantId }) {
      const safeTenantId = requireTenantId(tenantId);
      const rows = await prisma.sensitiveLibraryRelease.findMany({
        where: { status: "PUBLISHED", tenantId: safeTenantId },
        include: { publishedBy: true },
        orderBy: [{ isActive: "desc" }, { publishedAt: "desc" }, { id: "desc" }],
      });
      return rows.map(toReleaseDto);
    },

    async publishDraftRelease({ tenantId, draftId, publishedById, configVersion, snapshot }) {
      const safeTenantId = requireTenantId(tenantId);
      const publishedAt = new Date();
      const result = await prisma.$transaction(async (tx) => {
        const draft = await tx.sensitiveLibraryRelease.findFirst({
          where: { id: Number(draftId), tenantId: safeTenantId },
        });
        if (!draft) {
          const error = new Error("draft not found");
          error.status = 404;
          throw error;
        }
        if (draft.status !== "DRAFT") {
          const error = new Error("only draft can be published");
          error.status = 400;
          throw error;
        }
        await tx.sensitiveLibraryRelease.updateMany({
          where: { isActive: true, tenantId: safeTenantId },
          data: { isActive: false },
        });
        await tx.sensitiveLibraryRelease.update({
          where: { id: draft.id },
          data: {
            status: "PUBLISHED",
            isActive: true,
            configVersion,
            termsJson: JSON.stringify(snapshot.terms || []),
            cooccurrencesJson: JSON.stringify(snapshot.cooccurrences || []),
            listsJson: JSON.stringify(snapshot.lists || { groups: [], items: [] }),
            entitiesJson: JSON.stringify(snapshot.entities || []),
            themesJson: JSON.stringify(snapshot.themes || []),
            publishedAt,
            publishedById: Number(publishedById),
          },
        });
        return tx.sensitiveLibraryRelease.findUnique({
          where: { id: draft.id },
          include: { publishedBy: true },
        });
      });
      return result ? toReleaseDto(result) : null;
    },

    async activateRelease({ tenantId, id }) {
      const safeTenantId = requireTenantId(tenantId);
      const activated = await prisma.$transaction(async (tx) => {
        const target = await tx.sensitiveLibraryRelease.findFirst({
          where: { id: Number(id), tenantId: safeTenantId },
        });
        if (!target || target.status !== "PUBLISHED") {
          const error = new Error("published release not found");
          error.status = 404;
          throw error;
        }
        await tx.sensitiveLibraryRelease.updateMany({
          where: { isActive: true, tenantId: safeTenantId },
          data: { isActive: false },
        });
        await tx.sensitiveLibraryRelease.update({
          where: { id: target.id },
          data: { isActive: true },
        });
        return tx.sensitiveLibraryRelease.findUnique({
          where: { id: target.id },
          include: { publishedBy: true },
        });
      });
      return activated ? toReleaseDto(activated) : null;
    },

    async deactivateRelease({ tenantId, id }) {
      const safeTenantId = requireTenantId(tenantId);
      const updated = await prisma.$transaction(async (tx) => {
        const target = await tx.sensitiveLibraryRelease.findFirst({
          where: { id: Number(id), tenantId: safeTenantId },
        });
        if (!target || target.status !== "PUBLISHED") {
          const error = new Error("published release not found");
          error.status = 404;
          throw error;
        }
        await tx.sensitiveLibraryRelease.update({
          where: { id: target.id },
          data: { isActive: false },
        });
        return tx.sensitiveLibraryRelease.findUnique({
          where: { id: target.id },
          include: { publishedBy: true },
        });
      });
      return updated ? toReleaseDto(updated) : null;
    },

    async deleteDraftRelease({ tenantId, id }) {
      const safeTenantId = requireTenantId(tenantId);
      const existing = await prisma.sensitiveLibraryRelease.findFirst({
        where: { id: Number(id), tenantId: safeTenantId },
      });
      if (!existing || existing.status !== "DRAFT") {
        const error = new Error("draft not found");
        error.status = 404;
        throw error;
      }
      const deleted = await prisma.sensitiveLibraryRelease.delete({
        where: { id: Number(id) },
      });
      return toReleaseDto(deleted);
    },


    async getRulesMeta({ ruleIds, configVersions, ruleType, tenantId } = {}) {
      const normalizedRuleIds = normalizeStringArray(ruleIds);
      const normalizedVersions = normalizeStringArray(configVersions);
      const normalizedRuleType = ruleType ? String(ruleType).toUpperCase() : null;

      const safeTenantId = requireTenantId(tenantId);
      const entityMode = normalizedRuleType === "ENTITY";
      const themeMode = normalizedRuleType === "THEME";
      const tenantWhere = { tenantId: safeTenantId };
      const releasesPromise = normalizedVersions.length
        ? prisma.sensitiveLibraryRelease.findMany({
            where: { status: "PUBLISHED", configVersion: { in: normalizedVersions }, ...tenantWhere },
            include: { publishedBy: true },
            orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
          })
        : prisma.sensitiveLibraryRelease.findMany({
            where: { status: "PUBLISHED", isActive: true, ...tenantWhere },
            include: { publishedBy: true },
            orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
            take: 1,
          });

      const activeReleasePromise = prisma.sensitiveLibraryRelease.findFirst({
        where: { status: "PUBLISHED", isActive: true, ...tenantWhere },
        include: { publishedBy: true },
        orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      });

      const listMode = normalizedRuleType === "LIST";
      const currentGroupsPromise = listMode
        ? prisma.sensitiveListGroup.findMany({ where: tenantWhere })
        : Promise.resolve([]);
      const currentEntitiesPromise = entityMode
        ? prisma.sensitiveEntity.findMany({ where: tenantWhere })
        : Promise.resolve([]);
      const currentThemesPromise = themeMode
        ? prisma.sensitiveTheme.findMany({ where: tenantWhere })
        : Promise.resolve([]);

      const [releases, activeRelease, currentTerms, currentCooccurrences, currentGroups, currentEntities, currentThemes] = await Promise.all([
        releasesPromise,
        activeReleasePromise,
        listMode || entityMode || themeMode ? Promise.resolve([]) : prisma.sensitiveLibraryTerm.findMany({ where: tenantWhere }),
        listMode || entityMode || themeMode ? Promise.resolve([]) : prisma.sensitiveLibraryCooccurrence.findMany({ where: tenantWhere }),
        currentGroupsPromise,
        currentEntitiesPromise,
        currentThemesPromise,
      ]);

      const releaseByVersion = new Map();
      releases.forEach((release) => {
        if (release?.configVersion) {
          releaseByVersion.set(String(release.configVersion), release);
        }
      });

      const deprecatedMeta = resolveDeprecatedMeta(activeRelease);
      const currentIndex = listMode
        ? (() => {
            const index = new Map();
            currentGroups.forEach((group) => {
              const aliases = buildListRuleAliases(group.id, group.id);
              aliases.forEach((alias) => {
                index.set(String(alias), {
                  ruleType: "LIST",
                  enabled: group.enabled,
                  group,
                });
              });
            });
            return index;
          })()
        : indexCurrentRules({
            terms: currentTerms,
            cooccurrences: currentCooccurrences,
            entities: currentEntities,
            themes: currentThemes,
          });

      const versionsToProcess = normalizedVersions.length
        ? normalizedVersions
        : activeRelease?.configVersion
          ? [String(activeRelease.configVersion)]
          : [];

      const items = [];
      const seenKeys = new Set();
      const targetRuleSet = normalizedRuleIds.length ? new Set(normalizedRuleIds) : null;

      const pushItem = (item) => {
        const key = `${item.ruleId}::${item.configVersion || ""}`;
        if (seenKeys.has(key)) return;
        seenKeys.add(key);
        items.push(item);
      };

      versionsToProcess.forEach((version) => {
        const release = releaseByVersion.get(version) || null;
        const terms = release ? parseJsonArray(release.termsJson) : [];
        const cooccurrences = release ? parseJsonArray(release.cooccurrencesJson) : [];
        const lists = release ? parseJsonObject(release.listsJson) || { groups: [], items: [] } : { groups: [], items: [] };
        const entities = release ? parseJsonArray(release.entitiesJson) : [];
        const themes = release ? parseJsonArray(release.themesJson) : [];

        const handleRule = (nextRuleType, rule) => {
          const aliases = listMode
            ? buildListRuleAliases(`LIST_GROUP_${rule?.id ?? ""}`, rule?.id)
            : buildRuleAliases(rule, nextRuleType);
          const fallbackId = listMode
            ? `LIST_GROUP_${rule?.id ?? ""}`
            : nextRuleType === "TERM"
              ? rule?.term
              : nextRuleType === "COOCCURRENCE"
                ? rule?.anchor
                : nextRuleType === "ENTITY"
                  ? `ENTITY_${rule?.id ?? ""}`
                  : `THEME_${rule?.id ?? ""}`;
          const ruleId = String(rule?.ruleId ?? rule?.id ?? fallbackId ?? "").trim();
          if (!ruleId) return;
          if (targetRuleSet && !Array.from(aliases).some((alias) => targetRuleSet.has(String(alias)))) return;
          const current = Array.from(aliases).map((alias) => currentIndex.get(String(alias))).find(Boolean);
          const status = !current || current.enabled === false ? "DEPRECATED" : "ACTIVE";
          const deprecatedAtOverride = listMode && status === "DEPRECATED" ? current?.group?.updatedAt || null : null;
          pushItem(
            createMetaItem({
              ruleId,
              ruleType: nextRuleType,
              release,
              status,
              deprecatedMeta,
              deprecatedAtOverride,
            })
          );
        };

        if (listMode) {
          const listGroups = Array.isArray(lists.groups) ? lists.groups : [];
          listGroups.forEach((group) => handleRule("LIST", group));
        } else if (entityMode) {
          entities.forEach((entity) => handleRule("ENTITY", entity));
        } else if (themeMode) {
          themes.forEach((theme) => handleRule("THEME", theme));
        } else {
          terms.forEach((rule) => handleRule("TERM", rule));
          cooccurrences.forEach((rule) => handleRule("COOCCURRENCE", rule));
        }
      });

      if (targetRuleSet && versionsToProcess.length) {
        versionsToProcess.forEach((version) => {
          const release = releaseByVersion.get(version) || null;
          targetRuleSet.forEach((ruleId) => {
            const key = `${ruleId}::${version}`;
            if (seenKeys.has(key)) return;
            const parsedGroupId = listMode ? parseListGroupId(ruleId) : null;
            const current = parsedGroupId != null ? currentIndex.get(`LIST_GROUP_${parsedGroupId}`) : null;
            const deprecatedAtOverride = listMode ? current?.group?.updatedAt || null : null;
            pushItem(
              createMetaItem({
                ruleId,
                ruleType: listMode ? "LIST" : guessRuleTypeFromRuleId(ruleId),
                release,
                status: "DEPRECATED",
                deprecatedMeta,
                deprecatedAtOverride,
              })
            );
          });
        });
      }

      return { items };
    },

    async getEnabledTermsSnapshot({ tenantId }) {
      const safeTenantId = requireTenantId(tenantId);
      const rows = await prisma.sensitiveLibraryTerm.findMany({
        where: { tenantId: safeTenantId, enabled: true },
      });
      return rows.map(toTermDto);
    },

    async getEnabledCooccurrenceSnapshot({ tenantId }) {
      const safeTenantId = requireTenantId(tenantId);
      const rows = await prisma.sensitiveLibraryCooccurrence.findMany({
        where: { tenantId: safeTenantId, enabled: true },
      });
      return rows.map(toCooccurrenceDto);
    },

    async previewDiff({ nextConfigVersion, tenantId } = {}) {
      const safeTenantId = requireTenantId(tenantId);
      const tenantEnabledWhere = { tenantId: safeTenantId, enabled: true };
      const [active, terms, cooccurrences, entities, themes, listGroups, listItems] = await Promise.all([
        prisma.sensitiveLibraryRelease.findFirst({
          where: { status: "PUBLISHED", isActive: true, tenantId: safeTenantId },
        }),
        prisma.sensitiveLibraryTerm.findMany({ where: tenantEnabledWhere }),
        prisma.sensitiveLibraryCooccurrence.findMany({ where: tenantEnabledWhere }),
        prisma.sensitiveEntity.findMany({ where: tenantEnabledWhere }),
        prisma.sensitiveTheme.findMany({ where: tenantEnabledWhere }),
        prisma.sensitiveListGroup.findMany({ where: tenantEnabledWhere }),
        prisma.sensitiveListItem.findMany({ where: tenantEnabledWhere }),
      ]);

      const currentTermKeys = terms.map(toTermDto).map(canonicalTermKey).filter(Boolean);
      const currentCoKeys = cooccurrences
        .map(toCooccurrenceDto)
        .flatMap((rule) => canonicalCooccurrenceKeys(rule));
      const currentEntityKeys = entities.flatMap((entity) =>
        canonicalEntityKeys({
          ...entity,
          aliases: parseJsonArray(entity.aliasesJson),
        })
      );
      const currentThemeKeys = themes.flatMap((theme) => canonicalThemeKeys(theme));
      const currentListGroupKeys = listGroups.map((group) => String(group.id));
      const currentListItemKeys = listItems.map((item) => String(item.id));

      const activeTerms = active ? parseJsonArray(active.termsJson) : [];
      const activeCooccurrences = active ? parseJsonArray(active.cooccurrencesJson) : [];
      const activeLists = active ? parseJsonObject(active.listsJson) || { groups: [], items: [] } : { groups: [], items: [] };
      const activeEntities = active ? parseJsonArray(active.entitiesJson) : [];
      const activeThemes = active ? parseJsonArray(active.themesJson) : [];
      const activeTermKeys = activeTerms.map(canonicalTermKey).filter(Boolean);
      const activeCoKeys = activeCooccurrences.flatMap((rule) => canonicalCooccurrenceKeys(rule));
      const activeEntityKeys = activeEntities.flatMap((entity) => canonicalEntityKeys(entity));
      const activeThemeKeys = activeThemes.flatMap((theme) => canonicalThemeKeys(theme));
      const activeListGroupKeys = (activeLists.groups || []).map((group) => String(group?.id || ""));
      const activeListItemKeys = (activeLists.items || []).map((item) => String(item?.id || ""));

      return {
        nextConfigVersion,
        counts: {
          termsEnabled: currentTermKeys.length,
          cooccurrencesEnabled: cooccurrences.length,
          entitiesEnabled: entities.length,
          themesEnabled: themes.length,
          listGroupsEnabled: listGroups.length,
          listItemsEnabled: listItems.length,
        },
        diffSummary: {
          terms: diffKeySummary(currentTermKeys, activeTermKeys),
          cooccurrences: diffKeySummary(currentCoKeys, activeCoKeys),
          listGroups: diffKeySummary(currentListGroupKeys, activeListGroupKeys),
          listItems: diffKeySummary(currentListItemKeys, activeListItemKeys),
          entities: diffKeySummary(currentEntityKeys, activeEntityKeys),
          themes: diffKeySummary(currentThemeKeys, activeThemeKeys),
        },
      };
    },
  };
}

export default createSensitiveLibraryRepo;
