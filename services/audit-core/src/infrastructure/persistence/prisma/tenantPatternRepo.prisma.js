export function createTenantPatternRepo(prisma) {
  return {
    async findManyByTenant({ tenantId }) {
      return prisma.tenantPattern.findMany({
        where: { tenantId },
        orderBy: { updatedAt: "desc" },
      });
    },
    async findManyEnabledByTenant({ tenantId }) {
      return prisma.tenantPattern.findMany({
        where: { tenantId, enabled: true },
        orderBy: { updatedAt: "desc" },
      });
    },
    async create({ data }) {
      return prisma.tenantPattern.create({ data });
    },
    async findFirstByTenantAndId({ tenantId, id }) {
      return prisma.tenantPattern.findFirst({ where: { id, tenantId } });
    },
    async updateById({ id, data }) {
      return prisma.tenantPattern.update({ where: { id }, data });
    },
    async deleteById({ id }) {
      return prisma.tenantPattern.delete({ where: { id } });
    },
  };
}
