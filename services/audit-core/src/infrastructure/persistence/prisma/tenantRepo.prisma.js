export function createTenantRepo(prisma) {
  return {
    async findUnique({ where, select }) {
      return prisma.tenant.findUnique({ where, select });
    },
  };
}
