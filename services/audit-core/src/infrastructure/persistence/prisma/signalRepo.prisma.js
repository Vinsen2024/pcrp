export function createSignalRepo(prisma) {
  return {
    async createSignals({ data }) {
      if (!data.length) return;
      await prisma.riskSignal.createMany({ data });
    }
  };
}
