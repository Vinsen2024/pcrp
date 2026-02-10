export function createMachineReviewFindingRepo(prisma) {
  return {
    async findManyWithFeedbacks({ where, orderBy }) {
      return prisma.machineReviewFinding.findMany({
        where,
        orderBy,
        include: { feedbacks: true }
      });
    },
    async findById({ id }) {
      return prisma.machineReviewFinding.findUnique({
        where: { id },
        include: {
          job: {
            select: {
              id: true,
              effectiveAt: true,
              rulesetHash: true,
            },
          },
        },
      });
    },
    async createMany({ data }) {
      await prisma.machineReviewFinding.createMany({ data });
    }
  };
}
