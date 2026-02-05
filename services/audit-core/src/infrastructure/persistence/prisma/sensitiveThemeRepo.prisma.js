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

function normalizeBooleanFilter(value) {
  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;
  return null;
}

function toThemeDto(row) {
  return {
    id: row.id,
    tenantId: row.tenantId,
    code: row.code,
    name: row.name,
    description: row.description ?? null,
    dimension: row.dimension,
    reasonCode: row.reasonCode,
    level: normalizeLevel(row.level),
    enabled: row.enabled,
    createdBy: row.createdBy ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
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
      return rows.map(toThemeDto);
    },

    async findById({ id }) {
      const row = await prisma.sensitiveTheme.findUnique({ where: { id: Number(id) } });
      return row ? toThemeDto(row) : null;
    },

    async createTheme({ tenantId, createdBy, data }) {
      const code = normalizeString(data?.code);
      const name = normalizeString(data?.name);
      if (!code || !name) {
        const error = new Error("code and name are required");
        error.status = 400;
        throw error;
      }
      const created = await prisma.sensitiveTheme.create({
        data: {
          tenantId: Number(tenantId),
          code,
          name,
          description: data?.description == null ? null : String(data.description),
          dimension: String(data?.dimension || "政治"),
          reasonCode: data?.reasonCode == null ? null : String(data.reasonCode),
          level: normalizeLevel(data?.level),
          enabled: data?.enabled !== false,
          createdBy: createdBy == null ? null : Number(createdBy),
        },
      });
      return toThemeDto(created);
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
          dimension: data?.dimension ?? existing.dimension,
          reasonCode: data?.reasonCode ?? existing.reasonCode ?? null,
          level: normalizeLevel(data?.level ?? existing.level),
          enabled: data?.enabled ?? existing.enabled,
        },
      });
      return toThemeDto(updated);
    },

    async toggleEnabled({ id, enabled }) {
      const updated = await prisma.sensitiveTheme.update({
        where: { id: Number(id) },
        data: { enabled: Boolean(enabled) },
      });
      return toThemeDto(updated);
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
        dimension: row.dimension,
        reasonCode: row.reasonCode,
        level: normalizeLevel(row.level),
      }));
    },
  };
}

export default createSensitiveThemeRepo;
