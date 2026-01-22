export function createMachineReviewFeedbackRepo(prisma) {
  return {
    async create({ data }) {
      return prisma.machineReviewFeedback.create({ data });
    }
  };
}
