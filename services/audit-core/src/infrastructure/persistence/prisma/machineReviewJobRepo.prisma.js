export function createMachineReviewJobRepo(prisma) {
  return {
    async count({ where }) {
      return prisma.machineReviewJob.count({ where });
    },
    async findMany({ where, orderBy, skip, take }) {
      return prisma.machineReviewJob.findMany({ where, orderBy, skip, take });
    }
  };
}
