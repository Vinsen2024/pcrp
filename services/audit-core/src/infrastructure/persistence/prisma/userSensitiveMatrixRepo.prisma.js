export function createUserSensitiveMatrixRepo(prisma) {
  return {
    async listGroups({ tenantId }) {
      return prisma.userSensitiveGroup.findMany({
        where: { tenantId },
        orderBy: [{ updatedAt: "desc" }],
        include: { anchors: true, contexts: true, rule: true },
      });
    },
    async findGroupById({ tenantId, id }) {
      return prisma.userSensitiveGroup.findFirst({
        where: { id, tenantId },
        include: { anchors: true, contexts: true, rule: true },
      });
    },
    async createGroup({ data }) {
      return prisma.userSensitiveGroup.create({ data });
    },
    async updateGroup({ id, data }) {
      return prisma.userSensitiveGroup.update({ where: { id }, data });
    },
    async deleteGroup({ id }) {
      await prisma.userSensitiveGroup.delete({ where: { id } });
    },
    async createAnchors({ data }) {
      await prisma.userSensitiveAnchor.createMany({ data });
    },
    async deleteAnchor({ id }) {
      await prisma.userSensitiveAnchor.delete({ where: { id } });
    },
    async createContexts({ data }) {
      await prisma.userSensitiveContext.createMany({ data });
    },
    async deleteContext({ id }) {
      await prisma.userSensitiveContext.delete({ where: { id } });
    },
    async upsertRule({ where, create, update }) {
      return prisma.userSensitiveRule.upsert({ where, create, update });
    },
    async findAnchor({ where }) {
      return prisma.userSensitiveAnchor.findFirst({ where });
    },
    async findContext({ where }) {
      return prisma.userSensitiveContext.findFirst({ where });
    },
  };
}
