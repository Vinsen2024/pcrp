export function createTenantTermGroupRepo(prisma) {
  return {
    async findManyByTenant({ tenantId }) {
      return prisma.tenantTermGroup.findMany({
        where: { tenantId },
        orderBy: { updatedAt: "desc" },
        include: { members: { include: { term: true } } },
      });
    },
    async create({ data }) {
      return prisma.tenantTermGroup.create({ data });
    },
    async findFirstByTenantAndId({ tenantId, id }) {
      return prisma.tenantTermGroup.findFirst({ where: { id, tenantId } });
    },
    async findFirstByTenantAndIdWithMembers({ tenantId, id }) {
      return prisma.tenantTermGroup.findFirst({
        where: { id, tenantId },
        include: { members: { include: { term: true } } },
      });
    },
    async updateById({ id, data }) {
      return prisma.tenantTermGroup.update({ where: { id }, data });
    },
    async deleteById({ id }) {
      return prisma.tenantTermGroup.delete({ where: { id } });
    },
    async upsertMember({ groupId, termId }) {
      return prisma.tenantTermGroupMember.upsert({
        where: { groupId_termId: { groupId, termId } },
        create: { groupId, termId },
        update: {},
      });
    },
    async deleteMember({ groupId, termId }) {
      return prisma.tenantTermGroupMember.deleteMany({
        where: { groupId, termId },
      });
    }
  };
}
