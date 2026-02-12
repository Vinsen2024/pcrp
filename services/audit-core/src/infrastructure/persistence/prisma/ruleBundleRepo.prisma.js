function toSummary(row) {
  if (!row) return null;
  const payload = row.payloadJson && typeof row.payloadJson === 'object' ? row.payloadJson : {};
  const counts = payload?.meta?.counts || null;
  return {
    id: row.id,
    tenantId: row.tenantId,
    version: row.version,
    status: row.status,
    isActive: row.isActive,
    note: row.note ?? null,
    fingerprint: row.fingerprint,
    counts,
    createdBy: row.createdBy ?? null,
    createdAt: row.createdAt,
    publishedAt: row.publishedAt ?? null,
  };
}

export function createRuleBundleRepo(prisma) {
  return {
    async findActive({ tenantId }) {
      const row = await prisma.ruleBundle.findFirst({
        where: { tenantId: Number(tenantId), isActive: true, status: 'PUBLISHED' },
        orderBy: [{ version: 'desc' }],
      });
      return row ? { ...toSummary(row), payloadJson: row.payloadJson } : null;
    },
    async findById({ tenantId, id, includePayload = false }) {
      const row = await prisma.ruleBundle.findFirst({
        where: { tenantId: Number(tenantId), id: String(id) },
      });
      if (!row) return null;
      return includePayload ? { ...toSummary(row), payloadJson: row.payloadJson } : toSummary(row);
    },
    async listByTenant({ tenantId, page = 1, pageSize = 20 }) {
      const where = { tenantId: Number(tenantId) };
      const [total, items] = await Promise.all([
        prisma.ruleBundle.count({ where }),
        prisma.ruleBundle.findMany({
          where,
          orderBy: [{ version: 'desc' }],
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
      ]);
      return { total, items: items.map(toSummary), page, pageSize };
    },
    async publish({ tenantId, actorId, note, fingerprint, payloadJson }) {
      const safeTenantId = Number(tenantId);
      return prisma.$transaction(async (tx) => {
        const maxVersion = await tx.ruleBundle.aggregate({
          where: { tenantId: safeTenantId },
          _max: { version: true },
        });
        const version = Number(maxVersion?._max?.version || 0) + 1;
        await tx.ruleBundle.updateMany({
          where: { tenantId: safeTenantId, isActive: true },
          data: { isActive: false },
        });
        const created = await tx.ruleBundle.create({
          data: {
            tenantId: safeTenantId,
            version,
            status: 'PUBLISHED',
            isActive: true,
            note: note ?? null,
            fingerprint,
            payloadJson,
            createdBy: actorId == null ? null : Number(actorId),
            publishedAt: new Date(),
          },
        });
        return { ...toSummary(created), payloadJson: created.payloadJson };
      });
    },
    async activate({ tenantId, id }) {
      const safeTenantId = Number(tenantId);
      return prisma.$transaction(async (tx) => {
        const target = await tx.ruleBundle.findFirst({ where: { tenantId: safeTenantId, id: String(id) } });
        if (!target) return null;
        await tx.ruleBundle.updateMany({ where: { tenantId: safeTenantId, isActive: true }, data: { isActive: false } });
        const updated = await tx.ruleBundle.update({
          where: { id: target.id },
          data: { isActive: true, status: 'PUBLISHED', publishedAt: target.publishedAt || new Date() },
        });
        return { ...toSummary(updated), payloadJson: updated.payloadJson };
      });
    },
  };
}

export default createRuleBundleRepo;
