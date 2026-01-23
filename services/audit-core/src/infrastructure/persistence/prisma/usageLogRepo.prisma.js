export function createUsageLogRepo(prisma) {
  return {
    async findFirst({ where }) {
      return prisma.usageLog.findFirst({ where });
    },
  };
}
