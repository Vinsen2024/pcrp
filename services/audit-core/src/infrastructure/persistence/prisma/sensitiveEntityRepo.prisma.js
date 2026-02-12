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

function toEntityDto(row, bindings = null) {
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
    tagIds: bindings?.tagIds || [],
    groupIds: bindings?.groupIds || [],
  };
}

async function loadEntityBindingsMap(prisma, tenantId, entityIds = []) {
  const ids = Array.from(new Set((Array.isArray(entityIds) ? entityIds : []).map((id) => Number(id)).filter(Number.isFinite)));
  if (ids.length === 0) return new Map();
  const [tags, groups] = await Promise.all([
    prisma.sensitiveEntityTag.findMany({ where: { tenantId: Number(tenantId), entityId: { in: ids } }, select: { entityId: true, tagId: true } }),
    prisma.sensitiveEntityGroup.findMany({ where: { tenantId: Number(tenantId), entityId: { in: ids } }, select: { entityId: true, groupId: true } }),
  ]);
  const map = new Map();
  ids.forEach((id) => map.set(id, { tagIds: [], groupIds: [] }));
  tags.forEach((row) => map.get(row.entityId)?.tagIds.push(String(row.tagId)));
  groups.forEach((row) => map.get(row.entityId)?.groupIds.push(String(row.groupId)));
  return map;
}

async function replaceEntityBindings(prisma, { tenantId, entityId, tagIds = [], groupIds = [] }) {
  const safeTagIds = Array.from(new Set((Array.isArray(tagIds) ? tagIds : []).map((id) => String(id)).filter(Boolean)));
  const safeGroupIds = Array.from(new Set((Array.isArray(groupIds) ? groupIds : []).map((id) => String(id)).filter(Boolean)));
  await prisma.$transaction(async (tx) => {
    await tx.sensitiveEntityTag.deleteMany({ where: { tenantId: Number(tenantId), entityId: Number(entityId) } });
    await tx.sensitiveEntityGroup.deleteMany({ where: { tenantId: Number(tenantId), entityId: Number(entityId) } });
    if (safeTagIds.length > 0) await tx.sensitiveEntityTag.createMany({ data: safeTagIds.map((tagId) => ({ tenantId: Number(tenantId), entityId: Number(entityId), tagId })) });
    if (safeGroupIds.length > 0) await tx.sensitiveEntityGroup.createMany({ data: safeGroupIds.map((groupId) => ({ tenantId: Number(tenantId), entityId: Number(entityId), groupId })) });
  });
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
      const bindingMap = await loadEntityBindingsMap(prisma, Number(tenantId), rows.map((row) => row.id));
      return rows.map((row) => toEntityDto(row, bindingMap.get(row.id)));
    },

    async findById({ id }) {
      const row = await prisma.sensitiveEntity.findUnique({ where: { id: Number(id) } });
      if (!row) return null;
      const bound = (await loadEntityBindingsMap(prisma, row.tenantId, [row.id])).get(row.id);
      return toEntityDto(row, bound);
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
      const safeTenantId = Number(tenantId);
      const created = await prisma.sensitiveEntity.create({
        data: {
          tenantId: safeTenantId,
          type: normalizedType,
          name,
          aliasesJson: aliases.length > 0 ? JSON.stringify(aliases) : null,
          dimension: String(data.dimension),
          reasonCode: data?.reasonCode == null ? null : String(data.reasonCode),
          level: normalizeLevel(data?.level),
          enabled: data?.enabled !== false,
          createdBy: createdBy == null ? null : Number(createdBy),
        },
      });
      await replaceEntityBindings(prisma, { tenantId: safeTenantId, entityId: created.id, tagIds: data?.tagIds || [], groupIds: data?.groupIds || [] });
      const bound = (await loadEntityBindingsMap(prisma, safeTenantId, [created.id])).get(created.id);
      return toEntityDto(created, bound);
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
      await replaceEntityBindings(prisma, { tenantId: existing.tenantId, entityId: updated.id, tagIds: data?.tagIds || [], groupIds: data?.groupIds || [] });
      const bound = (await loadEntityBindingsMap(prisma, existing.tenantId, [updated.id])).get(updated.id);
      return toEntityDto(updated, bound);
    },

    async toggleEnabled({ id, enabled }) {
      const updated = await prisma.sensitiveEntity.update({
        where: { id: Number(id) },
        data: { enabled: Boolean(enabled) },
      });
      const bound = (await loadEntityBindingsMap(prisma, updated.tenantId, [updated.id])).get(updated.id);
      return toEntityDto(updated, bound);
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
