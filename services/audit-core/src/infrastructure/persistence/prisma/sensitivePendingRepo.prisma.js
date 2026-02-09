function parseJson(raw, fallback = null) {
  if (!raw || typeof raw !== "string") return fallback;
  try {
    return JSON.parse(raw);
  } catch (_error) {
    return fallback;
  }
}

function toPendingDto(row) {
  return {
    id: row.id,
    tenantId: row.tenantId,
    status: row.status,
    elementType: row.elementType,
    payload: parseJson(row.payloadJson, {}),
    binding: parseJson(row.bindingJson, {}),
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    reviewedBy: row.reviewedBy,
    reviewedAt: row.reviewedAt,
    reviewNote: row.reviewNote,
  };
}

export function createSensitivePendingRepo(prisma) {
  return {
    async listPending({ tenantId, status }) {
      const safeTenantId = Number(tenantId);
      const where = { tenantId: safeTenantId };
      if (status) where.status = String(status);
      const rows = await prisma.sensitiveLibraryPending.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      });
      return rows.map(toPendingDto);
    },

    async findById({ tenantId, id }) {
      const row = await prisma.sensitiveLibraryPending.findFirst({
        where: { id: Number(id), tenantId: Number(tenantId) },
      });
      return row ? toPendingDto(row) : null;
    },

    async createPending({ tenantId, elementType, payload, binding, createdBy }) {
      const created = await prisma.sensitiveLibraryPending.create({
        data: {
          tenantId: Number(tenantId),
          status: "PENDING",
          elementType: String(elementType),
          payloadJson: JSON.stringify(payload || {}),
          bindingJson: JSON.stringify(binding || {}),
          createdBy: createdBy == null ? null : Number(createdBy),
        },
      });
      return toPendingDto(created);
    },

    async updateStatus({ tenantId, id, status, reviewedBy, reviewNote }) {
      const updated = await prisma.sensitiveLibraryPending.updateMany({
        where: { id: Number(id), tenantId: Number(tenantId) },
        data: {
          status: String(status),
          reviewedBy: reviewedBy == null ? null : Number(reviewedBy),
          reviewedAt: new Date(),
          reviewNote: reviewNote == null ? null : String(reviewNote),
        },
      });
      return updated.count > 0;
    },

    async removePending({ tenantId, id }) {
      const result = await prisma.sensitiveLibraryPending.deleteMany({
        where: { id: Number(id), tenantId: Number(tenantId) },
      });
      return result.count > 0;
    },
  };
}

export default createSensitivePendingRepo;
