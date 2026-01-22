export function createMachineReviewJobWriteRepo(prisma) {
  return {
    async createJob({ data }) {
      return prisma.machineReviewJob.create({ data });
    },
    async updateJob({ id, data }) {
      return prisma.machineReviewJob.update({ where: { id }, data });
    }
  };
}
