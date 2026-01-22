export function createRiskSignalRepo(prisma) {
  return {
    async createManySignals({ data }) {
      return prisma.riskSignal.createMany({ data });
    },
    async count({ where }) {
      return prisma.riskSignal.count({ where });
    },
    async findMany({ where, orderBy, skip, take }) {
      return prisma.riskSignal.findMany({ where, orderBy, skip, take });
    }
  };
}
