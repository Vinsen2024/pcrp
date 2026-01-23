export function createBookRepo(prisma) {
  return {
    async findIsbnsByBookSearch({ title, author, publisher }) {
      const books = await prisma.book.findMany({
        where: {
          AND: [
            title ? { title: { contains: title } } : {},
            author ? { author: { contains: author } } : {},
            publisher ? { publisher: { contains: publisher } } : {}
          ]
        },
        select: { isbn: true }
      });
      return books.map((b) => b.isbn);
    },
    async findBooksByIsbns({ isbns }) {
      return prisma.book.findMany({ where: { isbn: { in: isbns } } });
    },
    async findBookByIsbn({ isbn }) {
      return prisma.book.findUnique({ where: { isbn } });
    },
    async upsertBook({ where, update, create }) {
      return prisma.book.upsert({ where, update, create });
    }
  };
}
