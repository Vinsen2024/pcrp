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
    async findBookById({ id }) {
      return prisma.book.findUnique({ where: { id } });
    },
    async findBooksByIds({ ids }) {
      return prisma.book.findMany({ where: { id: { in: ids } } });
    },
    async ensureBookByIsbn({ isbn, title }) {
      const existing = await prisma.book.findUnique({ where: { isbn } });
      if (existing) return existing;
      return prisma.book.create({
        data: {
          isbn,
          title: title || isbn,
        }
      });
    },
    async upsertBook({ where, update, create }) {
      return prisma.book.upsert({ where, update, create });
    }
  };
}
