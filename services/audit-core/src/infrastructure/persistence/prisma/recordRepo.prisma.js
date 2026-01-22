export function createRecordRepo(prisma) {
  return {
    async findLatestRecordsByTaskIds({ taskIds }) {
      return prisma.reviewRecord.findMany({
        where: { taskId: { in: taskIds } },
        orderBy: [{ createdAt: "desc" }]
      });
    },
    async findRecordIdsByTaskId({ taskId }) {
      const records = await prisma.reviewRecord.findMany({
        where: { taskId },
        select: { id: true }
      });
      return records.map((r) => r.id);
    },
    async createRecord({ data }) {
      return prisma.reviewRecord.create({ data });
    }
  };
}
