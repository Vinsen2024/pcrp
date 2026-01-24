function buildAssetWhere({ tenantId, bookId, taskId, role, type }) {
  const where = {
    tenantId,
    bookId,
  };
  if (taskId != null) where.taskId = taskId;
  if (role) where.role = role;
  if (type) where.type = type;
  return where;
}

export function createAssetRepo(prisma) {
  return {
    async findAssets({ tenantId, bookId, taskId, role, type }) {
      return prisma.bookAsset.findMany({
        where: buildAssetWhere({ tenantId, bookId, taskId, role, type }),
        orderBy: { createdAt: "desc" },
      });
    },
    async findAssetById({ id }) {
      return prisma.bookAsset.findUnique({ where: { id } });
    },
    async createAsset({ data }) {
      return prisma.bookAsset.create({ data });
    },
    async updateAsset({ id, data }) {
      return prisma.bookAsset.update({ where: { id }, data });
    },
    async softDeleteAsset({ id }) {
      return prisma.bookAsset.update({ where: { id }, data: { status: "DELETED" } });
    },
    async softDeleteActiveCovers({ tenantId, bookId, bookVersion }) {
      const where = {
        tenantId,
        bookId,
        role: "METADATA",
        type: "COVER",
        status: "ACTIVE",
      };
      if (bookVersion == null) {
        where.bookVersion = null;
      } else {
        where.bookVersion = bookVersion;
      }
      return prisma.bookAsset.updateMany({ where, data: { status: "DELETED" } });
    },
  };
}

export default createAssetRepo;
