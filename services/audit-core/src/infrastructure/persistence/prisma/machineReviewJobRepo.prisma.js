export function createMachineReviewJobRepo(prisma) {
  return {
    async count({ where }) {
      return prisma.machineReviewJob.count({ where });
    },
    async findMany({ where, orderBy, skip, take }) {
      return prisma.machineReviewJob.findMany({ where, orderBy, skip, take });
    },
    async create({ data }) {
      return prisma.machineReviewJob.create({ data });
    },
    async update({ where, data }) {
      return prisma.machineReviewJob.update({ where, data });
    },
    async findByIdempotencyKey({ idempotencyKey }) {
      if (!idempotencyKey) return null;
      return prisma.machineReviewJob.findUnique({ where: { idempotencyKey } });
    }
  };
}
