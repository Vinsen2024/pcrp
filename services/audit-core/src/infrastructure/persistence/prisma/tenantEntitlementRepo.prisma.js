export function createTenantEntitlementRepo(prisma) {
  return {
    async findByTenantAndFeature({ tenantId, feature }) {
      return prisma.tenantEntitlement.findUnique({
        where: { tenantId_feature: { tenantId, feature: String(feature) } },
      });
    }
  };
}
