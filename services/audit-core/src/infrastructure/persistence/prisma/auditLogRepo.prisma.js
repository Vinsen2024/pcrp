export function createAuditLogRepo(prisma) {
  return {
    async createAuditLog({ data }) {
      return prisma.auditLog.create({ data });
    }
  };
}
