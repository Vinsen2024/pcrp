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

function normalizeType(type) {
  const raw = String(type || "").trim().toUpperCase();
  if (raw === "CONTRIBUTOR" || raw === "PUBLISHER") return raw;
  return null;
}

function normalizeName(name) {
  return String(name || "").trim();
}

function normalizeAliasesInput(aliases) {
  if (aliases == null || aliases === "") return [];
  if (Array.isArray(aliases)) {
    return aliases.map((item) => normalizeName(item)).filter(Boolean);
  }
  return String(aliases)
    .split(/\r?\n/)
    .map((line) => normalizeName(line))
    .filter(Boolean);
}

function dedupeAliases(aliases, primaryName) {
  const primary = normalizeName(primaryName).toLowerCase();
  const seen = new Set();
  const result = [];
  aliases.forEach((alias) => {
    const normalized = normalizeName(alias);
    if (!normalized) return;
    const key = normalized.toLowerCase();
    if (key === primary) return;
    if (seen.has(key)) return;
    seen.add(key);
    result.push(normalized);
  });
  return result;
}

function normalizeBooleanFilter(value) {
  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;
  return null;
}

function toEntityDto(row) {
  const aliases = dedupeAliases(parseJsonArray(row.aliasesJson), row.name);
  return {
    id: row.id,
    tenantId: row.tenantId,
    type: row.type,
    name: row.name,
    aliases,
    aliasesJson: row.aliasesJson ?? null,
    aliasesCount: aliases.length,
    dimension: row.dimension,
    reasonCode: row.reasonCode,
    level: normalizeLevel(row.level),
    enabled: row.enabled,
    createdBy: row.createdBy ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function buildWhere({ tenantId, type, enabled }) {
  const where = { tenantId: Number(tenantId) };
  const normalizedType = normalizeType(type);
  if (normalizedType) where.type = normalizedType;
  if (enabled === true || enabled === "true") where.enabled = true;
  if (enabled === false || enabled === "false") where.enabled = false;
  return where;
}

export function createSensitiveEntityRepo(prisma) {
  return {
    normalizeType,

    async listEntities({ tenantId, type, enabled, published }) {
      const normalizedType = normalizeType(type);
      if (!normalizedType) {
        const error = new Error("entity type is required");
        error.status = 400;
        throw error;
      }
      const where = buildWhere({ tenantId, type: normalizedType, enabled });
      const publishedFilter = normalizeBooleanFilter(published);
      if (publishedFilter != null) {
        const active = await prisma.sensitiveLibraryRelease.findFirst({
          where: { status: "PUBLISHED", isActive: true, tenantId: Number(tenantId) },
        });
        const activeEntities = active ? parseJsonArray(active.entitiesJson) : [];
        const activeIds = activeEntities.map((item) => Number(item?.id)).filter(Number.isFinite);
        where.id = publishedFilter ? { in: activeIds } : { notIn: activeIds };
      }
      const rows = await prisma.sensitiveEntity.findMany({
        where,
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      });
      return rows.map(toEntityDto);
    },

    async findById({ id }) {
      const row = await prisma.sensitiveEntity.findUnique({ where: { id: Number(id) } });
      return row ? toEntityDto(row) : null;
    },

    async createEntity({ tenantId, createdBy, data }) {
      const normalizedType = normalizeType(data?.type);
      const name = normalizeName(data?.name);
      if (!normalizedType || !name) {
        const error = new Error("type and name are required");
        error.status = 400;
        throw error;
      }
      const aliases = dedupeAliases(normalizeAliasesInput(data?.aliases), name);
      const created = await prisma.sensitiveEntity.create({
        data: {
          tenantId: Number(tenantId),
          type: normalizedType,
          name,
          aliasesJson: aliases.length > 0 ? JSON.stringify(aliases) : null,
          dimension: String(data?.dimension || "政治"),
          reasonCode: data?.reasonCode == null ? null : String(data.reasonCode),
          level: normalizeLevel(data?.level),
          enabled: data?.enabled !== false,
          createdBy: createdBy == null ? null : Number(createdBy),
        },
      });
      return toEntityDto(created);
    },

    async updateEntity({ id, data }) {
      const existing = await prisma.sensitiveEntity.findUnique({ where: { id: Number(id) } });
      if (!existing) return null;
      const nextType = normalizeType(data?.type ?? existing.type);
      const nextName = normalizeName(data?.name ?? existing.name);
      if (!nextType || !nextName) {
        const error = new Error("type and name are required");
        error.status = 400;
        throw error;
      }
      const aliases = dedupeAliases(normalizeAliasesInput(data?.aliases ?? parseJsonArray(existing.aliasesJson)), nextName);
      const updated = await prisma.sensitiveEntity.update({
        where: { id: Number(id) },
        data: {
          type: nextType,
          name: nextName,
          aliasesJson: aliases.length > 0 ? JSON.stringify(aliases) : null,
          dimension: data?.dimension ?? existing.dimension,
          reasonCode: data?.reasonCode ?? existing.reasonCode ?? null,
          level: normalizeLevel(data?.level ?? existing.level),
          enabled: data?.enabled ?? existing.enabled,
        },
      });
      return toEntityDto(updated);
    },

    async toggleEnabled({ id, enabled }) {
      const updated = await prisma.sensitiveEntity.update({
        where: { id: Number(id) },
        data: { enabled: Boolean(enabled) },
      });
      return toEntityDto(updated);
    },

    async getEnabledSnapshot({ tenantId }) {
      const rows = await prisma.sensitiveEntity.findMany({
        where: { tenantId: Number(tenantId), enabled: true },
        orderBy: [{ type: "asc" }, { id: "asc" }],
      });
      return rows.map((row) => ({
        id: row.id,
        type: row.type,
        name: row.name,
        aliases: dedupeAliases(parseJsonArray(row.aliasesJson), row.name),
        dimension: row.dimension,
        reasonCode: row.reasonCode,
        level: normalizeLevel(row.level),
      }));
    },
  };
}

export default createSensitiveEntityRepo;
