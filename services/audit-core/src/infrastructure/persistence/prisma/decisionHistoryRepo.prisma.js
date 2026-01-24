export function createDecisionHistoryRepo(prisma) {
  return {
    async createHistory({ data }) {
      return prisma.reviewDecisionHistory.create({ data });
    },
    async findByTaskId({ taskId }) {
      return prisma.reviewDecisionHistory.findMany({
        where: { taskId },
        orderBy: [{ operatedAt: "desc" }],
      });
    },
  };
}
