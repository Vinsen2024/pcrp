export function createTaskRepo(prisma) {
  return {
    async countTasks({ where }) {
      return prisma.reviewTask.count({ where });
    },
    async findTasks({ where, orderBy, skip, take }) {
      return prisma.reviewTask.findMany({ where, orderBy, skip, take });
    },
    async findTaskById({ id }) {
      return prisma.reviewTask.findUnique({ where: { id } });
    },
    async updateTask({ id, data }) {
      return prisma.reviewTask.update({ where: { id }, data });
    }
  };
}
