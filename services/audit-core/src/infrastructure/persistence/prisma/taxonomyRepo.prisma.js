function toStatus(status) {
  return String(status || 'ENABLED').toUpperCase() === 'DISABLED' ? 'DISABLED' : 'ENABLED';
}

function asPaged({ items, total, page, pageSize }) {
  return { items, total, page, pageSize };
}

export function createTaxonomyRepo(prisma) {
  return {
    async listTags({ tenantId, page = 1, pageSize = 20, query = '', status = '' }) {
      const where = { tenantId: Number(tenantId) };
      if (query) where.OR = [{ name: { contains: String(query) } }, { category: { contains: String(query) } }];
      if (status) where.status = toStatus(status);
      const [total, items] = await Promise.all([
        prisma.sensitiveTag.count({ where }),
        prisma.sensitiveTag.findMany({ where, orderBy: [{ createdAt: 'desc' }], skip: (page - 1) * pageSize, take: pageSize }),
      ]);
      return asPaged({ items, total, page, pageSize });
    },
    async createTag({ tenantId, data }) {
      return prisma.sensitiveTag.create({ data: { tenantId: Number(tenantId), ...data, status: toStatus(data?.status) } });
    },
    async updateTag({ tenantId, id, data }) {
      const row = await prisma.sensitiveTag.findFirst({ where: { tenantId: Number(tenantId), id: String(id) } });
      if (!row) return null;
      return prisma.sensitiveTag.update({ where: { id: row.id }, data: { ...data, status: data?.status ? toStatus(data.status) : undefined } });
    },
    async listGroups({ tenantId, page = 1, pageSize = 20, query = '', status = '' }) {
      const where = { tenantId: Number(tenantId) };
      if (query) where.name = { contains: String(query) };
      if (status) where.status = toStatus(status);
      const [total, items] = await Promise.all([
        prisma.sensitiveGroup.count({ where }),
        prisma.sensitiveGroup.findMany({ where, orderBy: [{ createdAt: 'desc' }], skip: (page - 1) * pageSize, take: pageSize }),
      ]);
      return asPaged({ items, total, page, pageSize });
    },
    async createGroup({ tenantId, data }) {
      return prisma.sensitiveGroup.create({ data: { tenantId: Number(tenantId), ...data, status: toStatus(data?.status) } });
    },
    async updateGroup({ tenantId, id, data }) {
      const row = await prisma.sensitiveGroup.findFirst({ where: { tenantId: Number(tenantId), id: String(id) } });
      if (!row) return null;
      return prisma.sensitiveGroup.update({ where: { id: row.id }, data: { ...data, status: data?.status ? toStatus(data.status) : undefined } });
    },
    async getEnabledTagIds({ tenantId }) {
      const rows = await prisma.sensitiveTag.findMany({ where: { tenantId: Number(tenantId), status: 'ENABLED' }, select: { id: true } });
      return new Set(rows.map((r) => String(r.id)));
    },
    async getEnabledGroupIds({ tenantId }) {
      const rows = await prisma.sensitiveGroup.findMany({ where: { tenantId: Number(tenantId), status: 'ENABLED' }, select: { id: true } });
      return new Set(rows.map((r) => String(r.id)));
    },
  };
}

export default createTaxonomyRepo;
