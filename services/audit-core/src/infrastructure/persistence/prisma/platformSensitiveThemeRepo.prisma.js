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

function toThemeDto(row) {
  return {
    id: row.id,
    tenantId: 0,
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
  };
}

function buildWhere({ enabled }) {
  const where = {};
  if (enabled === true || enabled === "true") where.enabled = true;
  if (enabled === false || enabled === "false") where.enabled = false;
  return where;
}

export function createPlatformSensitiveThemeRepo(prisma) {
  return {
    async listThemes({ enabled, published }) {
      const where = buildWhere({ enabled });
      const publishedFilter = normalizeBooleanFilter(published);
      if (publishedFilter != null) {
        const active = await prisma.platformSensitiveLibraryRelease.findFirst({
          where: { status: "PUBLISHED", isActive: true },
        });
        const activeThemes = active ? parseJsonArray(active.themesJson) : [];
        const activeIds = activeThemes.map((item) => Number(item?.id)).filter(Number.isFinite);
        where.id = publishedFilter ? { in: activeIds } : { notIn: activeIds };
      }
      const rows = await prisma.platformSensitiveTheme.findMany({
        where,
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      });
      return rows.map(toThemeDto);
    },

    async findById({ id }) {
      const row = await prisma.platformSensitiveTheme.findUnique({ where: { id: Number(id) } });
      return row ? toThemeDto(row) : null;
    },

    async createTheme({ createdBy, data }) {
      const code = normalizeString(data?.code);
      const name = normalizeString(data?.name);
      if (!code || !name) {
        const error = new Error("code and name are required");
        error.status = 400;
        throw error;
      }
      const created = await prisma.platformSensitiveTheme.create({
        data: {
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
      return toThemeDto(created);
    },

    async updateTheme({ id, data }) {
      const existing = await prisma.platformSensitiveTheme.findUnique({ where: { id: Number(id) } });
      if (!existing) return null;
      const code = normalizeString(data?.code ?? existing.code);
      const name = normalizeString(data?.name ?? existing.name);
      if (!code || !name) {
        const error = new Error("code and name are required");
        error.status = 400;
        throw error;
      }
      const updated = await prisma.platformSensitiveTheme.update({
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
      return toThemeDto(updated);
    },

    async toggleEnabled({ id, enabled }) {
      const updated = await prisma.platformSensitiveTheme.update({
        where: { id: Number(id) },
        data: { enabled: Boolean(enabled) },
      });
      return toThemeDto(updated);
    },

    async getEnabledSnapshot() {
      const rows = await prisma.platformSensitiveTheme.findMany({
        where: { enabled: true },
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

export default createPlatformSensitiveThemeRepo;
