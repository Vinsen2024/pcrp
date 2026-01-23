export function createDecisionRepo(prisma) {
  return {
    async createDecision({ data }) {
      return prisma.reviewDecision.create({ data });
    },
    async count({ where }) {
      return prisma.reviewDecision.count({ where });
    },
    async findMany({ where, orderBy, skip, take, select }) {
      return prisma.reviewDecision.findMany({ where, orderBy, skip, take, select });
    },
    async findLatestByIsbn({ isbn }) {
      return prisma.reviewDecision.findFirst({
        where: { isbn },
        orderBy: [{ createdAt: "desc" }],
      });
    },
    async findFirstByRecordId({ recordId }) {
      return prisma.reviewDecision.findFirst({ where: { recordId } });
    },
    async updateById({ id, data }) {
      return prisma.reviewDecision.update({ where: { id }, data });
    },
  };
}
