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
    }
  };
}
