export function createDecisionRepo(prisma) {
  return {
    async createDecision({ data }) {
      return prisma.reviewDecision.create({ data });
    }
  };
}
