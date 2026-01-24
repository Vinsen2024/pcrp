export function createAssetAnnotationRepo(prisma) {
  return {
    async findAnnotationsByAssetId({ assetId }) {
      return prisma.assetAnnotation.findMany({
        where: { assetId },
        orderBy: { createdAt: "desc" },
      });
    },
    async findAnnotationById({ id }) {
      return prisma.assetAnnotation.findUnique({ where: { id } });
    },
    async createAnnotation({ data }) {
      return prisma.assetAnnotation.create({ data });
    },
    async updateAnnotation({ id, data }) {
      return prisma.assetAnnotation.update({ where: { id }, data });
    },
    async deleteAnnotation({ id }) {
      return prisma.assetAnnotation.delete({ where: { id } });
    },
  };
}

export default createAssetAnnotationRepo;
