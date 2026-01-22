export function createUserMatrixRepo(prisma) {
  return {
    async listEnabledUserGroups({ tenantId }) {
      return prisma.userSensitiveGroup.findMany({
        where: { tenantId, enabled: true },
        include: { anchors: true, contexts: true, rule: true },
      });
    }
  };
}
