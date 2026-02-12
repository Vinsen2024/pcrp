import { PrismaClient } from "@prisma/client";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required");

async function createPrismaClient() {
  try {
    const [{ PrismaPg }, pgMod] = await Promise.all([
      import("@prisma/adapter-pg"),
      import("pg"),
    ]);
    const { Pool } = pgMod.default || pgMod;
    const pool = new Pool({ connectionString });
    const adapter = new PrismaPg(pool);
    return new PrismaClient({ adapter });
  } catch (_error) {
    // Fallback for slim runtime images where @prisma/adapter-pg may be omitted.
    return new PrismaClient({ datasources: { db: { url: connectionString } } });
  }
}

export const prisma = await createPrismaClient();
