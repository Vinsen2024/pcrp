function parseJsonArray(raw) {
  if (!raw || typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_error) {
    return [];
  }
}

function normalizeLevel(level) {
  const raw = String(level || "").toUpperCase();
  if (["HIGH", "MEDIUM", "LOW"].includes(raw)) return raw;
  return "MEDIUM";
}

function normalizeString(value) {
  return String(value || "").trim();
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

function normalizeBooleanFilter(value) {
  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;
  return null;
}

function toThemeDto(row, bindings = null) {
  return {
    id: row.id,
    tenantId: row.tenantId,
    code: row.code,
    name: row.name,
    description: row.description ?? null,
    aliases: normalizeStringList(parseJsonArray(row.aliasesJson)),
    variants: normalizeStringList(parseJsonArray(row.variantsJson)),
    synonyms: normalizeStringList(parseJsonArray(row.synonymsJson)),
    dimension: row.dimension,
    reasonCode: row.reasonCode,
    level: normalizeLevel(row.level),
    enabled: row.enabled,
    createdBy: row.createdBy ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    tagIds: bindings?.tagIds || [],
    groupIds: bindings?.groupIds || [],
  };
}

async function loadThemeBindingsMap(prisma, tenantId, themeIds = []) {
  const ids = Array.from(new Set((Array.isArray(themeIds) ? themeIds : []).map((id) => Number(id)).filter(Number.isFinite)));
  if (ids.length === 0) return new Map();
  const [tags, groups] = await Promise.all([
    prisma.sensitiveThemeTag.findMany({ where: { tenantId: Number(tenantId), themeId: { in: ids } }, select: { themeId: true, tagId: true } }),
    prisma.sensitiveThemeGroup.findMany({ where: { tenantId: Number(tenantId), themeId: { in: ids } }, select: { themeId: true, groupId: true } }),
  ]);
  const map = new Map();
  ids.forEach((id) => map.set(id, { tagIds: [], groupIds: [] }));
  tags.forEach((row) => map.get(row.themeId)?.tagIds.push(String(row.tagId)));
  groups.forEach((row) => map.get(row.themeId)?.groupIds.push(String(row.groupId)));
  return map;
}

async function replaceThemeBindings(prisma, { tenantId, themeId, tagIds = [], groupIds = [] }) {
  const safeTagIds = Array.from(new Set((Array.isArray(tagIds) ? tagIds : []).map((id) => String(id)).filter(Boolean)));
  const safeGroupIds = Array.from(new Set((Array.isArray(groupIds) ? groupIds : []).map((id) => String(id)).filter(Boolean)));
  await prisma.$transaction(async (tx) => {
    await tx.sensitiveThemeTag.deleteMany({ where: { tenantId: Number(tenantId), themeId: Number(themeId) } });
    await tx.sensitiveThemeGroup.deleteMany({ where: { tenantId: Number(tenantId), themeId: Number(themeId) } });
    if (safeTagIds.length > 0) await tx.sensitiveThemeTag.createMany({ data: safeTagIds.map((tagId) => ({ tenantId: Number(tenantId), themeId: Number(themeId), tagId })) });
    if (safeGroupIds.length > 0) await tx.sensitiveThemeGroup.createMany({ data: safeGroupIds.map((groupId) => ({ tenantId: Number(tenantId), themeId: Number(themeId), groupId })) });
  });
}

function buildWhere({ tenantId, enabled }) {
  const where = { tenantId: Number(tenantId) };
  if (enabled === true || enabled === "true") where.enabled = true;
  if (enabled === false || enabled === "false") where.enabled = false;
  return where;
}

export function createSensitiveThemeRepo(prisma) {
  return {
    async listThemes({ tenantId, enabled, published }) {
      const where = buildWhere({ tenantId, enabled });
      const publishedFilter = normalizeBooleanFilter(published);
      if (publishedFilter != null) {
        const active = await prisma.sensitiveLibraryRelease.findFirst({
          where: { status: "PUBLISHED", isActive: true, tenantId: Number(tenantId) },
        });
        const activeThemes = active ? parseJsonArray(active.themesJson) : [];
        const activeIds = activeThemes.map((item) => Number(item?.id)).filter(Number.isFinite);
        where.id = publishedFilter ? { in: activeIds } : { notIn: activeIds };
      }
      const rows = await prisma.sensitiveTheme.findMany({
        where,
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      });
      const bindingMap = await loadThemeBindingsMap(prisma, Number(tenantId), rows.map((row) => row.id));
      return rows.map((row) => toThemeDto(row, bindingMap.get(row.id)));
    },

    async findById({ id }) {
      const row = await prisma.sensitiveTheme.findUnique({ where: { id: Number(id) } });
      if (!row) return null;
      const bound = (await loadThemeBindingsMap(prisma, row.tenantId, [row.id])).get(row.id);
      return toThemeDto(row, bound);
    },

    async createTheme({ tenantId, createdBy, data }) {
      const code = normalizeString(data?.code);
      const name = normalizeString(data?.name);
      if (!code || !name) {
        const error = new Error("code and name are required");
        error.status = 400;
        throw error;
      }
      const safeTenantId = Number(tenantId);
      const created = await prisma.sensitiveTheme.create({
        data: {
          tenantId: safeTenantId,
          code,
          name,
          description: data?.description == null ? null : String(data.description),
          aliasesJson: JSON.stringify(normalizeStringList(data?.aliases)),
          variantsJson: JSON.stringify(normalizeStringList(data?.variants)),
          synonymsJson: JSON.stringify(normalizeStringList(data?.synonyms)),
          dimension: String(data.dimension),
          reasonCode: data?.reasonCode == null ? null : String(data.reasonCode),
          level: normalizeLevel(data?.level),
          enabled: data?.enabled !== false,
          createdBy: createdBy == null ? null : Number(createdBy),
        },
      });
      await replaceThemeBindings(prisma, { tenantId: safeTenantId, themeId: created.id, tagIds: data?.tagIds || [], groupIds: data?.groupIds || [] });
      const bound = (await loadThemeBindingsMap(prisma, safeTenantId, [created.id])).get(created.id);
      return toThemeDto(created, bound);
    },

    async updateTheme({ id, data }) {
      const existing = await prisma.sensitiveTheme.findUnique({ where: { id: Number(id) } });
      if (!existing) return null;
      const code = normalizeString(data?.code ?? existing.code);
      const name = normalizeString(data?.name ?? existing.name);
      if (!code || !name) {
        const error = new Error("code and name are required");
        error.status = 400;
        throw error;
      }
      const updated = await prisma.sensitiveTheme.update({
        where: { id: Number(id) },
        data: {
          code,
          name,
          description: data?.description ?? existing.description,
          aliasesJson: data?.aliases === undefined ? existing.aliasesJson : JSON.stringify(normalizeStringList(data?.aliases)),
          variantsJson: data?.variants === undefined ? existing.variantsJson : JSON.stringify(normalizeStringList(data?.variants)),
          synonymsJson: data?.synonyms === undefined ? existing.synonymsJson : JSON.stringify(normalizeStringList(data?.synonyms)),
          dimension: data?.dimension ?? existing.dimension,
          reasonCode: data?.reasonCode ?? existing.reasonCode ?? null,
          level: normalizeLevel(data?.level ?? existing.level),
          enabled: data?.enabled ?? existing.enabled,
        },
      });
      await replaceThemeBindings(prisma, { tenantId: existing.tenantId, themeId: updated.id, tagIds: data?.tagIds || [], groupIds: data?.groupIds || [] });
      const bound = (await loadThemeBindingsMap(prisma, existing.tenantId, [updated.id])).get(updated.id);
      return toThemeDto(updated, bound);
    },

    async toggleEnabled({ id, enabled }) {
      const updated = await prisma.sensitiveTheme.update({
        where: { id: Number(id) },
        data: { enabled: Boolean(enabled) },
      });
      const bound = (await loadThemeBindingsMap(prisma, updated.tenantId, [updated.id])).get(updated.id);
      return toThemeDto(updated, bound);
    },

    async getEnabledSnapshot({ tenantId }) {
      const rows = await prisma.sensitiveTheme.findMany({
        where: { tenantId: Number(tenantId), enabled: true },
        orderBy: [{ id: "asc" }],
      });
      return rows.map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        aliases: normalizeStringList(parseJsonArray(row.aliasesJson)),
        variants: normalizeStringList(parseJsonArray(row.variantsJson)),
        synonyms: normalizeStringList(parseJsonArray(row.synonymsJson)),
        dimension: row.dimension,
        reasonCode: row.reasonCode,
        level: normalizeLevel(row.level),
      }));
    },
  };
}

export default createSensitiveThemeRepo;
