export function createTenantTermRepo(prisma) {
  return {
    async findManyByTenant({ tenantId, query }) {
      return prisma.tenantTerm.findMany({
        where: {
          tenantId,
          text: query ? { contains: query } : undefined,
        },
        orderBy: { updatedAt: "desc" },
        select: { id: true, text: true },
      });
    },
    async create({ data, select }) {
      return prisma.tenantTerm.create({ data, select });
    },
    async findFirstByTenantAndId({ tenantId, id }) {
      return prisma.tenantTerm.findFirst({ where: { id, tenantId } });
    }
  };
}
