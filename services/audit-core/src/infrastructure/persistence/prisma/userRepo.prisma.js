export function createUserRepo(prisma) {
  return {
    async findMany({ where, orderBy, select }) {
      return prisma.user.findMany({ where, orderBy, select });
    },
    async findUnique({ where, include, select }) {
      return prisma.user.findUnique({ where, include, select });
    },
    async create({ data, select }) {
      return prisma.user.create({ data, select });
    },
    async update({ where, data, select }) {
      return prisma.user.update({ where, data, select });
    },
    async count({ where }) {
      return prisma.user.count({ where });
    },
  };
}
