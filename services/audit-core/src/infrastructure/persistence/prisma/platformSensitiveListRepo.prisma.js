const LIST_TYPES = new Set(["BLACK", "WHITE"]);
const MATCH_TYPE = "ISBN";

function parseJsonObject(raw) {
  if (!raw || typeof raw !== "string") return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch (_error) {
    return null;
  }
}

function normalizeBooleanFilter(value) {
  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;
  return null;
}

function normalizeListType(value) {
  const raw = String(value || "").trim().toUpperCase();
  return LIST_TYPES.has(raw) ? raw : null;
}

function normalizeMatchType(value) {
  const raw = String(value || MATCH_TYPE).trim().toUpperCase();
  return raw === MATCH_TYPE ? MATCH_TYPE : null;
}

function toGroupDto(row) {
  return {
    id: row.id,
    tenantId: 0,
    name: row.name,
    listType: row.listType,
    enabled: row.enabled,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toItemDto(row) {
  return {
    id: row.id,
    tenantId: 0,
    groupId: row.groupId,
    matchType: row.matchType,
    matchValue: row.matchValue,
    reason: row.reason,
    enabled: row.enabled,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function parsePaging({ page, pageSize }) {
  const safePageSize = Math.min(100, Math.max(1, Number(pageSize) || 20));
  const safePage = Math.max(1, Number(page) || 1);
  const skip = (safePage - 1) * safePageSize;
  return { safePageSize, safePage, skip };
}

function buildGroupWhere({ listType, enabled, query }) {
  const where = {};
  const normalizedType = listType ? normalizeListType(listType) : null;
  if (normalizedType) where.listType = normalizedType;
  if (enabled === true || enabled === "true") where.enabled = true;
  if (enabled === false || enabled === "false") where.enabled = false;
  if (query) {
    where.name = { contains: String(query).trim() };
  }
  return where;
}

function buildItemWhere({ groupId, enabled, matchValue }) {
  const where = {};
  if (Number.isFinite(Number(groupId))) where.groupId = Number(groupId);
  if (enabled === true || enabled === "true") where.enabled = true;
  if (enabled === false || enabled === "false") where.enabled = false;
  if (matchValue) {
    where.matchValue = { contains: String(matchValue).trim() };
  }
  where.matchType = MATCH_TYPE;
  return where;
}

function mapSnapshotGroup(group) {
  return { id: group.id, name: group.name, groupName: group.name, listType: group.listType };
}

function mapSnapshotItem(item) {
  return {
    id: item.id,
    groupId: item.groupId,
    matchType: item.matchType,
    matchValue: item.matchValue,
    reason: item.reason,
  };
}

export function createPlatformSensitiveListRepo(prisma) {
  return {
    async listGroups(args) {
      const { safePage, safePageSize, skip } = parsePaging(args);
      const where = buildGroupWhere(args);
      const publishedFilter = normalizeBooleanFilter(args.published);
      if (publishedFilter != null) {
        const active = await prisma.platformSensitiveLibraryRelease.findFirst({
          where: { status: "PUBLISHED", isActive: true },
        });
        const activeLists = active ? parseJsonObject(active.listsJson) || { groups: [], items: [] } : { groups: [], items: [] };
        const activeIds = (activeLists.groups || []).map((group) => Number(group?.id)).filter(Number.isFinite);
        where.id = publishedFilter ? { in: activeIds } : { notIn: activeIds };
      }
      const [total, items] = await prisma.$transaction([
        prisma.platformSensitiveListGroup.count({ where }),
        prisma.platformSensitiveListGroup.findMany({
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
        items: items.map(toGroupDto),
      };
    },

    async createGroup({ data }) {
      const listType = normalizeListType(data?.listType);
      if (!listType) {
        const error = new Error("listType must be BLACK or WHITE");
        error.status = 400;
        throw error;
      }
      const created = await prisma.platformSensitiveListGroup.create({
        data: {
          name: String(data?.name || "").trim(),
          listType,
          enabled: data?.enabled !== false,
          createdBy: Number(data?.createdBy),
        },
      });
      return toGroupDto(created);
    },

    async updateGroup({ id, data }) {
      const existing = await prisma.platformSensitiveListGroup.findFirst({
        where: { id: Number(id) },
      });
      if (!existing) return null;
      const listType = data?.listType ? normalizeListType(data.listType) : existing.listType;
      if (!listType) {
        const error = new Error("listType must be BLACK or WHITE");
        error.status = 400;
        throw error;
      }
      const updated = await prisma.platformSensitiveListGroup.update({
        where: { id: existing.id },
        data: {
          name: data?.name == null ? existing.name : String(data.name).trim(),
          listType,
          enabled: data?.enabled == null ? existing.enabled : Boolean(data.enabled),
        },
      });
      return toGroupDto(updated);
    },

    async toggleGroupEnabled({ id, enabled }) {
      const existing = await prisma.platformSensitiveListGroup.findFirst({
        where: { id: Number(id) },
      });
      if (!existing) return null;
      const updated = await prisma.platformSensitiveListGroup.update({
        where: { id: existing.id },
        data: { enabled: Boolean(enabled) },
      });
      return toGroupDto(updated);
    },

    async findGroupById({ id }) {
      const row = await prisma.platformSensitiveListGroup.findFirst({
        where: { id: Number(id) },
      });
      return row ? toGroupDto(row) : null;
    },

    async listItems(args) {
      const { safePage, safePageSize, skip } = parsePaging(args);
      const where = buildItemWhere(args);
      const publishedFilter = normalizeBooleanFilter(args.published);
      if (publishedFilter != null) {
        const active = await prisma.platformSensitiveLibraryRelease.findFirst({
          where: { status: "PUBLISHED", isActive: true },
        });
        const activeLists = active ? parseJsonObject(active.listsJson) || { groups: [], items: [] } : { groups: [], items: [] };
        const activeIds = (activeLists.items || []).map((item) => Number(item?.id)).filter(Number.isFinite);
        where.id = publishedFilter ? { in: activeIds } : { notIn: activeIds };
      }
      const [total, items] = await prisma.$transaction([
        prisma.platformSensitiveListItem.count({ where }),
        prisma.platformSensitiveListItem.findMany({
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
        items: items.map(toItemDto),
      };
    },

    async createItem({ data }) {
      const matchType = normalizeMatchType(data?.matchType);
      if (!matchType) {
        const error = new Error("matchType must be ISBN");
        error.status = 400;
        throw error;
      }
      const group = await prisma.platformSensitiveListGroup.findFirst({
        where: { id: Number(data?.groupId) },
      });
      if (!group) {
        const error = new Error("group not found");
        error.status = 404;
        throw error;
      }
      const created = await prisma.platformSensitiveListItem.create({
        data: {
          groupId: group.id,
          matchType,
          matchValue: String(data?.matchValue || "").trim(),
          reason: data?.reason == null ? null : String(data.reason).trim() || null,
          enabled: data?.enabled !== false,
        },
      });
      return toItemDto(created);
    },

    async createManyItems({ items }) {
      const rows = Array.isArray(items) ? items : [];
      if (rows.length === 0) return { count: 0 };
      const groupId = Number(rows[0]?.groupId);
      const group = await prisma.platformSensitiveListGroup.findFirst({
        where: { id: groupId },
      });
      if (!group) {
        const error = new Error("group not found");
        error.status = 404;
        throw error;
      }
      const data = rows.map((item) => {
        const matchType = normalizeMatchType(item?.matchType);
        if (!matchType) {
          const error = new Error("matchType must be ISBN");
          error.status = 400;
          throw error;
        }
        return {
          groupId: group.id,
          matchType,
          matchValue: String(item?.matchValue || "").trim(),
          reason: item?.reason == null ? null : String(item.reason).trim() || null,
          enabled: item?.enabled !== false,
        };
      });
      return prisma.platformSensitiveListItem.createMany({ data, skipDuplicates: true });
    },

    async updateItem({ id, data }) {
      const existing = await prisma.platformSensitiveListItem.findFirst({
        where: { id: Number(id) },
      });
      if (!existing) return null;
      const matchType = data?.matchType ? normalizeMatchType(data.matchType) : existing.matchType;
      if (!matchType) {
        const error = new Error("matchType must be ISBN");
        error.status = 400;
        throw error;
      }
      let nextGroupId = existing.groupId;
      if (data?.groupId != null) {
        const group = await prisma.platformSensitiveListGroup.findFirst({
          where: { id: Number(data.groupId) },
        });
        if (!group) {
          const error = new Error("group not found");
          error.status = 404;
          throw error;
        }
        nextGroupId = group.id;
      }
      const updated = await prisma.platformSensitiveListItem.update({
        where: { id: existing.id },
        data: {
          groupId: nextGroupId,
          matchType,
          matchValue: data?.matchValue == null ? existing.matchValue : String(data.matchValue).trim(),
          reason: data?.reason === undefined ? existing.reason : data.reason == null ? null : String(data.reason).trim() || null,
          enabled: data?.enabled == null ? existing.enabled : Boolean(data.enabled),
        },
      });
      return toItemDto(updated);
    },

    async toggleItemEnabled({ id, enabled }) {
      const existing = await prisma.platformSensitiveListItem.findFirst({
        where: { id: Number(id) },
      });
      if (!existing) return null;
      const updated = await prisma.platformSensitiveListItem.update({
        where: { id: existing.id },
        data: { enabled: Boolean(enabled) },
      });
      return toItemDto(updated);
    },

    async findItemById({ id }) {
      const row = await prisma.platformSensitiveListItem.findFirst({
        where: { id: Number(id) },
      });
      return row ? toItemDto(row) : null;
    },

    async getEnabledListSnapshot() {
      const groups = await prisma.platformSensitiveListGroup.findMany({
        where: { enabled: true },
        include: {
          items: {
            where: { enabled: true, matchType: MATCH_TYPE },
          },
        },
        orderBy: [{ id: "asc" }],
      });
      const snapshotGroups = groups.map(mapSnapshotGroup);
      const snapshotItems = groups.flatMap((group) => group.items.map(mapSnapshotItem));
      return {
        groups: snapshotGroups,
        items: snapshotItems,
      };
    },
  };
}

export default createPlatformSensitiveListRepo;
