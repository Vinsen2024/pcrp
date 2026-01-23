export function createTenantEntitlementRepo(prisma) {
  return {
    async findByTenantAndFeature({ tenantId, feature }) {
      return prisma.tenantEntitlement.findUnique({
        where: { tenantId_feature: { tenantId, feature: String(feature) } },
      });
    },
    async findMany({ where, select, orderBy }) {
      return prisma.tenantEntitlement.findMany({
        where,
        select,
        orderBy,
      });
    },
    async upsert({ where, create, update, select }) {
      return prisma.tenantEntitlement.upsert({
        where,
        create,
        update,
        select,
      });
    }
  };
}
