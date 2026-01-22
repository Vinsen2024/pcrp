export function createSensitiveTermRepo(prisma) {
  return {
    async listEnabledTerms() {
      return prisma.sensitiveTerm.findMany({ where: { enabled: true } });
    }
  };
}
