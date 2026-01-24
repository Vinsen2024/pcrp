function parseJson(raw) {
  if (!raw || typeof raw !== "string") return null;
  try {
    return JSON.parse(raw);
  } catch (_error) {
    return null;
  }
}

function toDto(row) {
  return {
    id: row.id,
    tenantId: row.tenantId,
    bookId: row.bookId,
    taskId: row.taskId,
    kind: row.kind,
    listType: row.listType,
    groupId: row.groupId,
    groupName: row.groupName,
    action: row.action,
    configVersion: row.configVersion,
    occurredAt: row.occurredAt,
    details: parseJson(row.detailsJson),
  };
}

export function createReviewDecisionEventRepo(prisma) {
  return {
    async findRecentDuplicate({ tenantId, taskId, configVersion, action, windowStart }) {
      if (!taskId) return null;
      const row = await prisma.reviewDecisionEvent.findFirst({
        where: {
          tenantId: Number(tenantId),
          taskId: Number(taskId),
          configVersion: String(configVersion),
          action: String(action),
          occurredAt: { gte: windowStart },
        },
        orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
      });
      return row ? toDto(row) : null;
    },

    async createEvent({ data }) {
      const created = await prisma.reviewDecisionEvent.create({
        data: {
          tenantId: Number(data.tenantId),
          bookId: Number(data.bookId),
          taskId: data.taskId == null ? null : Number(data.taskId),
          kind: String(data.kind),
          listType: String(data.listType),
          groupId: data.groupId == null ? null : Number(data.groupId),
          groupName: String(data.groupName || ""),
          action: String(data.action),
          configVersion: String(data.configVersion),
          occurredAt: data.occurredAt || new Date(),
          detailsJson: data.detailsJson == null ? null : String(data.detailsJson),
        },
      });
      return toDto(created);
    },

    async listEvents({ tenantId, bookId, taskId, kind, limit }) {
      const safeLimit = Math.min(50, Math.max(1, Number(limit) || 5));
      const where = {
        tenantId: Number(tenantId),
        bookId: Number(bookId),
      };
      if (taskId != null && Number.isFinite(Number(taskId))) {
        where.taskId = Number(taskId);
      }
      if (kind) where.kind = String(kind);
      const rows = await prisma.reviewDecisionEvent.findMany({
        where,
        orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
        take: safeLimit,
      });
      return rows.map(toDto);
    },
  };
}

export default createReviewDecisionEventRepo;
