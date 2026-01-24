export function createAssetRecognitionJobRepo(prisma) {
  return {
    async findJobsByAssetId({ assetId }) {
      return prisma.assetRecognitionJob.findMany({
        where: { assetId },
        orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
      });
    },
    async findLatestJobByAssetId({ assetId }) {
      return prisma.assetRecognitionJob.findFirst({
        where: { assetId },
        orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
      });
    },
    async createJob({ data }) {
      return prisma.assetRecognitionJob.create({ data });
    },
    async updateJob({ id, data }) {
      return prisma.assetRecognitionJob.update({ where: { id }, data });
    },
  };
}

export default createAssetRecognitionJobRepo;
