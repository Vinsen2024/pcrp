export function createSensitiveTermRepo(prisma) {
  return {
    async listEnabledTerms() {
      return prisma.sensitiveTerm.findMany({ where: { enabled: true } });
    },
    async count({ where }) {
      return prisma.sensitiveTerm.count({ where });
    },
    async findMany({ where, orderBy, skip, take }) {
      return prisma.sensitiveTerm.findMany({ where, orderBy, skip, take });
    },
    async create({ data }) {
      return prisma.sensitiveTerm.create({ data });
    },
    async findUniqueById({ id }) {
      return prisma.sensitiveTerm.findUnique({ where: { id } });
    },
    async updateById({ id, data }) {
      return prisma.sensitiveTerm.update({ where: { id }, data });
    },
    async deleteById({ id }) {
      return prisma.sensitiveTerm.delete({ where: { id } });
    },
    async createMany({ data }) {
      return prisma.sensitiveTerm.createMany({ data });
    },
  };
}
