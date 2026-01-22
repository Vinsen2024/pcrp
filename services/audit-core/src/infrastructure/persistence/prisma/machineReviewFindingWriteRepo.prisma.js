export function createMachineReviewFindingWriteRepo(prisma) {
  return {
    async createManyFindings({ data }) {
      return prisma.machineReviewFinding.createMany({ data });
    }
  };
}
