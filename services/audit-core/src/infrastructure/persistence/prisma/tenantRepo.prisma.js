export function createTenantRepo(prisma) {
  return {
    async findUnique({ where, select }) {
      return prisma.tenant.findUnique({ where, select });
    },
    async findMany({ orderBy, select }) {
      return prisma.tenant.findMany({ orderBy, select });
    },
    async create({ data }) {
      return prisma.tenant.create({ data });
    },
    async update({ where, data, select }) {
      return prisma.tenant.update({ where, data, select });
    },
  };
}
