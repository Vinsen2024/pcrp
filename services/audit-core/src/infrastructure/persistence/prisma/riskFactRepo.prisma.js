function buildRiskFactWhere({ tenantId, bookId, taskId }) {
  const where = { tenantId };
  if (taskId != null) {
    where.taskId = taskId;
  } else if (bookId) {
    where.bookId = bookId;
  }
  return where;
}

export function createRiskFactRepo(prisma) {
  return {
    async findRiskFacts({ tenantId, bookId, taskId }) {
      return prisma.riskFact.findMany({
        where: buildRiskFactWhere({ tenantId, bookId, taskId }),
        orderBy: { createdAt: "desc" },
      });
    },
    async findRiskFactById({ id }) {
      return prisma.riskFact.findUnique({ where: { id } });
    },
    async createRiskFact({ data }) {
      return prisma.riskFact.create({ data });
    },
    async updateRiskFact({ id, data }) {
      return prisma.riskFact.update({ where: { id }, data });
    },
  };
}

export default createRiskFactRepo;
