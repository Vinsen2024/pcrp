export function createDictRepo(prisma) {
  return {
    async findEnabledByTypes({ types }) {
      return prisma.dictItem.findMany({
        where: { dictType: { in: types }, enabled: true },
        orderBy: [{ dictType: "asc" }, { sort: "asc" }]
      });
    }
  };
}
