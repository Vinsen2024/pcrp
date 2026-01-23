export function createPlatformMatrixRepo(prisma) {
  return {
    async findAssignmentWithPublish({ tenantId }) {
      return prisma.platformSensitiveAssignment.findFirst({
        where: { tenantId },
        include: { publish: true },
      });
    },
    async findActivePublish() {
      return prisma.platformSensitivePublish.findFirst({ where: { active: true } });
    },
    async listEnabledGroupsWithAnchorsContextsRules() {
      return prisma.platformSensitiveGroup.findMany({
        where: { enabled: true },
        include: { anchors: true, contexts: true, rule: true },
      });
    },
    async listGroupsWithAnchorsContextsRules() {
      return prisma.platformSensitiveGroup.findMany({
        orderBy: [{ updatedAt: "desc" }],
        include: { anchors: true, contexts: true, rule: true },
      });
    },
    async createGroup({ data }) {
      return prisma.platformSensitiveGroup.create({ data });
    },
    async findGroupById({ id }) {
      return prisma.platformSensitiveGroup.findFirst({
        where: { id },
        include: { anchors: true, contexts: true, rule: true },
      });
    },
    async updateGroup({ id, data }) {
      return prisma.platformSensitiveGroup.update({ where: { id }, data });
    },
    async deleteGroup({ id }) {
      await prisma.platformSensitiveGroup.delete({ where: { id } });
    },
    async createAnchors({ data }) {
      await prisma.platformSensitiveAnchor.createMany({ data });
    },
    async findAnchor({ where }) {
      return prisma.platformSensitiveAnchor.findFirst({ where });
    },
    async deleteAnchor({ id }) {
      await prisma.platformSensitiveAnchor.delete({ where: { id } });
    },
    async createContexts({ data }) {
      await prisma.platformSensitiveContext.createMany({ data });
    },
    async findContext({ where }) {
      return prisma.platformSensitiveContext.findFirst({ where });
    },
    async deleteContext({ id }) {
      await prisma.platformSensitiveContext.delete({ where: { id } });
    },
    async upsertRule({ where, create, update }) {
      return prisma.platformSensitiveRule.upsert({ where, create, update });
    },
    async listPublishes({ orderBy }) {
      return prisma.platformSensitivePublish.findMany({ orderBy });
    },
    async countPublishesSince({ since }) {
      return prisma.platformSensitivePublish.count({ where: { createdAt: { gte: since } } });
    },
    async countAssignmentsSince({ since }) {
      return prisma.platformSensitiveAssignment.count({ where: { createdAt: { gte: since } } });
    },
    async findLatestAssignment() {
      return prisma.platformSensitiveAssignment.findFirst({ orderBy: [{ createdAt: "desc" }] });
    },
    async listPublishesLimited({ take }) {
      return prisma.platformSensitivePublish.findMany({
        orderBy: [{ createdAt: "desc" }],
        take,
      });
    },
    async listAssignmentsLimited({ take }) {
      return prisma.platformSensitiveAssignment.findMany({
        orderBy: [{ createdAt: "desc" }],
        take,
        include: { publish: true },
      });
    },
    async deactivatePublishes({ where, data }) {
      await prisma.platformSensitivePublish.updateMany({ where, data });
    },
    async createPublish({ data }) {
      return prisma.platformSensitivePublish.create({ data });
    },
    async findPublishById({ id }) {
      return prisma.platformSensitivePublish.findUnique({ where: { id } });
    },
    async findPublishByVersion({ version }) {
      return prisma.platformSensitivePublish.findUnique({ where: { version } });
    },
    async upsertAssignment({ where, create, update }) {
      return prisma.platformSensitiveAssignment.upsert({ where, create, update });
    }
  };
}
