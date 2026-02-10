export function createMachineReviewConfigRepo(prisma) {
  return {
    async findFirst() {
      return prisma.machineReviewConfig.findFirst();
    },
    async createDefault() {
      return prisma.machineReviewConfig.create({
        data: { enabled: true, autoRun: true, quota: 0, usedCount: 0, textStandardizeEnableNFKC: false, textStandardizeEnableHansConversion: false, textStandardizeEnablePunctGapFold: false }
      });
    },
    async updateById({ id, data }) {
      return prisma.machineReviewConfig.update({ where: { id }, data });
    }
  };
}
