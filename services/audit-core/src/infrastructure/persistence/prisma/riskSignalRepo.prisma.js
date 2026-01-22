export function createRiskSignalRepo(prisma) {
  return {
    async createManySignals({ data }) {
      return prisma.riskSignal.createMany({ data });
    }
  };
}
