export function createAttachmentRepo(prisma) {
  return {
    async findUploadSessionIdsByTaskId({ taskId }) {
      const sessions = await prisma.uploadSession.findMany({
        where: { boundTaskId: taskId },
        select: { id: true }
      });
      return sessions.map((s) => s.id);
    },
    async findActiveUploadSessionByTaskId({ boundTaskId, now }) {
      return prisma.uploadSession.findFirst({
        where: {
          boundTaskId,
          expireAt: { gt: now }
        },
        orderBy: { createdAt: "desc" }
      });
    },
    async createUploadSession({ data }) {
      return prisma.uploadSession.create({ data });
    },
    async findUploadSessionById({ id }) {
      return prisma.uploadSession.findUnique({ where: { id } });
    },
    async findAttachmentsByUploadSessionId({ uploadSessionId }) {
      return prisma.reviewAttachment.findMany({
        where: { uploadSessionId },
        orderBy: { createdAt: "asc" }
      });
    },
    async findAttachmentsBySessionIdsOrRecordIds({ sessionIds, recordIds }) {
      const conditions = [];
      if (sessionIds.length) conditions.push({ uploadSessionId: { in: sessionIds } });
      if (recordIds.length) conditions.push({ recordId: { in: recordIds } });
      if (conditions.length === 0) return [];
      return prisma.reviewAttachment.findMany({
        where: { OR: conditions },
        orderBy: { createdAt: "asc" }
      });
    },
    async findAttachmentById({ id }) {
      return prisma.reviewAttachment.findUnique({ where: { id } });
    },
    async createAttachment({ data }) {
      return prisma.reviewAttachment.create({ data });
    },
    async deleteAttachment({ id }) {
      await prisma.reviewAttachment.delete({ where: { id } });
    },
    async attachSessionToRecord({ uploadSessionId, recordId }) {
      await prisma.reviewAttachment.updateMany({
        where: { uploadSessionId, recordId: null },
        data: { recordId }
      });
    }
  };
}
