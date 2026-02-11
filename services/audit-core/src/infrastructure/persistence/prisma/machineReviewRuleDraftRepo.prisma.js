function requireTenantId(tenantId) {
  const parsed = Number(tenantId);
  if (!Number.isFinite(parsed)) {
    const error = new Error("tenantId is required");
    error.status = 400;
    throw error;
  }
  return parsed;
}

function toDto(row) {
  if (!row) return null;
  return {
    tenantId: row.tenantId,
    id: row.id,
    ruleType: row.ruleType,
    ruleTrack: row.ruleTrack,
    status: row.status,
    payloadJson: row.payloadJson ?? null,
    createdBy: row.createdBy ?? null,
    updatedBy: row.updatedBy ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    lastPublishedAt: row.lastPublishedAt ?? null,
    publishedRulesetHash: row.publishedRulesetHash ?? null,
  };
}

export function createMachineReviewRuleDraftRepo(prisma) {
  return {
    async listByTenant({ tenantId }) {
      const safeTenantId = requireTenantId(tenantId);
      const rows = await prisma.machineReviewRuleDraft.findMany({
        where: { tenantId: safeTenantId },
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      });
      return rows.map(toDto);
    },

    async findById({ tenantId, id }) {
      const safeTenantId = requireTenantId(tenantId);
      const row = await prisma.machineReviewRuleDraft.findUnique({
        where: { tenantId_id: { tenantId: safeTenantId, id: String(id) } },
      });
      return toDto(row);
    },

    async upsert({ tenantId, id, data }) {
      const safeTenantId = requireTenantId(tenantId);
      const row = await prisma.machineReviewRuleDraft.upsert({
        where: { tenantId_id: { tenantId: safeTenantId, id: String(id) } },
        create: {
          tenantId: safeTenantId,
          id: String(id),
          ruleType: String(data.ruleType),
          ruleTrack: String(data.ruleTrack),
          status: String(data.status || "DRAFT"),
          payloadJson: data.payloadJson ?? null,
          createdBy: data.createdBy == null ? null : Number(data.createdBy),
          updatedBy: data.updatedBy == null ? null : Number(data.updatedBy),
          lastPublishedAt: data.lastPublishedAt ?? null,
          publishedRulesetHash: data.publishedRulesetHash ?? null,
        },
        update: {
          ruleType: data.ruleType == null ? undefined : String(data.ruleType),
          ruleTrack: data.ruleTrack == null ? undefined : String(data.ruleTrack),
          status: data.status == null ? undefined : String(data.status),
          payloadJson: data.payloadJson === undefined ? undefined : data.payloadJson,
          updatedBy: data.updatedBy === undefined ? undefined : (data.updatedBy == null ? null : Number(data.updatedBy)),
          lastPublishedAt: data.lastPublishedAt === undefined ? undefined : data.lastPublishedAt,
          publishedRulesetHash: data.publishedRulesetHash === undefined ? undefined : data.publishedRulesetHash,
        },
      });
      return toDto(row);
    },

    async update({ tenantId, id, data }) {
      const safeTenantId = requireTenantId(tenantId);
      const existing = await prisma.machineReviewRuleDraft.findUnique({
        where: { tenantId_id: { tenantId: safeTenantId, id: String(id) } },
      });
      if (!existing) return null;
      const row = await prisma.machineReviewRuleDraft.update({
        where: { tenantId_id: { tenantId: safeTenantId, id: String(id) } },
        data: {
          ruleType: data.ruleType == null ? undefined : String(data.ruleType),
          ruleTrack: data.ruleTrack == null ? undefined : String(data.ruleTrack),
          status: data.status == null ? undefined : String(data.status),
          payloadJson: data.payloadJson === undefined ? undefined : data.payloadJson,
          updatedBy: data.updatedBy === undefined ? undefined : (data.updatedBy == null ? null : Number(data.updatedBy)),
          lastPublishedAt: data.lastPublishedAt === undefined ? undefined : data.lastPublishedAt,
          publishedRulesetHash: data.publishedRulesetHash === undefined ? undefined : data.publishedRulesetHash,
        },
      });
      return toDto(row);
    },

    async markPublished({ tenantId, ids, rulesetHash, publishedAt }) {
      const safeTenantId = requireTenantId(tenantId);
      const targetIds = Array.isArray(ids) ? ids.map((id) => String(id)) : [];
      if (targetIds.length === 0) return { count: 0 };
      return prisma.machineReviewRuleDraft.updateMany({
        where: { tenantId: safeTenantId, id: { in: targetIds } },
        data: {
          status: "ACTIVE",
          lastPublishedAt: publishedAt,
          publishedRulesetHash: rulesetHash,
        },
      });
    },

    async deleteById({ tenantId, id }) {
      const safeTenantId = requireTenantId(tenantId);
      const existing = await prisma.machineReviewRuleDraft.findUnique({
        where: { tenantId_id: { tenantId: safeTenantId, id: String(id) } },
      });
      if (!existing) return null;
      await prisma.machineReviewRuleDraft.delete({
        where: { tenantId_id: { tenantId: safeTenantId, id: String(id) } },
      });
      return { ok: true };
    },
  };
}

export default createMachineReviewRuleDraftRepo;
