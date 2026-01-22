export function createReviewRecordRepo(prisma) {
  return {
    async count({ where }) {
      return prisma.reviewRecord.count({ where });
    },
    async findManyWithTaskAndAttachments({ where, orderBy, skip, take }) {
      return prisma.reviewRecord.findMany({
        where,
        include: { task: true, attachments: true },
        orderBy,
        skip,
        take,
      });
    },
    async findManyWithTask({ where, orderBy, take }) {
      return prisma.reviewRecord.findMany({
        where,
        include: { task: true },
        orderBy,
        take,
      });
    },
    async findUniqueWithTask({ id }) {
      return prisma.reviewRecord.findUnique({
        where: { id },
        include: { task: true },
      });
    },
    async updateById({ id, data }) {
      return prisma.reviewRecord.update({ where: { id }, data });
    },
  };
}
