export function createDecisionRepo(prisma) {
  return {
    async createDecision({ data }) {
      return prisma.reviewDecision.create({ data });
    },
    async count({ where }) {
      return prisma.reviewDecision.count({ where });
    },
    async findMany({ where, orderBy, skip, take, select }) {
      return prisma.reviewDecision.findMany({ where, orderBy, skip, take, select });
    },
    async findLatestSubmittedByBookId({ bookId }) {
      return prisma.reviewDecision.findFirst({
        where: { bookId, status: "SUBMITTED" },
        orderBy: [{ decidedAt: "desc" }, { createdAt: "desc" }],
      });
    },
    async findDraftByTaskId({ taskId }) {
      return prisma.reviewDecision.findFirst({
        where: { taskId, status: "DRAFT" },
        orderBy: [{ updatedAt: "desc" }],
      });
    },
    async findLatestSubmittedByTaskId({ taskId }) {
      return prisma.reviewDecision.findFirst({
        where: { taskId, status: "SUBMITTED" },
        orderBy: [{ decidedAt: "desc" }, { createdAt: "desc" }],
      });
    },
    async findLatestSubmittedByTaskIds({ taskIds }) {
      if (!taskIds.length) return [];
      return prisma.reviewDecision.findMany({
        where: { taskId: { in: taskIds }, status: "SUBMITTED" },
        orderBy: [{ decidedAt: "desc" }, { createdAt: "desc" }],
      });
    },
    async findDraftsByTaskIds({ taskIds }) {
      if (!taskIds.length) return [];
      return prisma.reviewDecision.findMany({
        where: { taskId: { in: taskIds }, status: "DRAFT" },
        orderBy: [{ updatedAt: "desc" }],
      });
    },
    async upsertDraftByTaskId({ taskId, create, update }) {
      const existing = await prisma.reviewDecision.findFirst({
        where: { taskId, status: "DRAFT" },
      });
      if (existing) {
        const decision = await prisma.reviewDecision.update({
          where: { id: existing.id },
          data: update,
        });
        return { decision, created: false };
      }
      const decision = await prisma.reviewDecision.create({
        data: {
          ...create,
          taskId,
          status: "DRAFT",
        }
      });
      return { decision, created: true };
    },
    async submitDraft({ taskId, data }) {
      const draft = await prisma.reviewDecision.findFirst({
        where: { taskId, status: "DRAFT" },
        orderBy: [{ updatedAt: "desc" }],
      });
      if (!draft) return null;
      return prisma.reviewDecision.update({
        where: { id: draft.id },
        data: {
          ...data,
          status: "SUBMITTED",
        }
      });
    },
    async createSubmitted({ data }) {
      return prisma.reviewDecision.create({
        data: {
          ...data,
          status: "SUBMITTED",
        }
      });
    },
    async updateSubmittedUnlocked({ taskId, data }) {
      const submitted = await prisma.reviewDecision.findFirst({
        where: { taskId, status: "SUBMITTED" },
        orderBy: [{ decidedAt: "desc" }, { createdAt: "desc" }],
      });
      if (!submitted) return { error: "NOT_FOUND" };
      if (submitted.consumedAt) return { error: "LOCKED", decision: submitted };
      const updated = await prisma.reviewDecision.update({
        where: { id: submitted.id },
        data,
      });
      return { decision: updated };
    },
    async markConsumedIfNeeded({ id }) {
      const current = await prisma.reviewDecision.findUnique({ where: { id } });
      if (!current) return null;
      if (current.consumedAt) return current;
      return prisma.reviewDecision.update({
        where: { id },
        data: { consumedAt: new Date() },
      });
    },
    async findPassForeverCandidates({ bookId }) {
      return prisma.reviewDecision.findMany({
        where: {
          bookId,
          status: "SUBMITTED",
          decisionType: "PASS_FOREVER",
        },
        orderBy: [{ decidedAt: "desc" }, { createdAt: "desc" }],
      });
    },
    async updateById({ id, data }) {
      return prisma.reviewDecision.update({ where: { id }, data });
    },
    async findById({ id }) {
      return prisma.reviewDecision.findUnique({ where: { id } });
    },
  };
}
