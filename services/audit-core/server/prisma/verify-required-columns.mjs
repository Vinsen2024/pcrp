import { PrismaClient } from "@prisma/client";

const REQUIRED = {
  SensitiveLibraryTerm: ["aliasesJson", "variantsJson", "synonymsJson"],
  PlatformSensitiveLibraryTerm: ["aliasesJson", "variantsJson", "synonymsJson"],
  SensitiveTheme: ["aliasesJson", "variantsJson", "synonymsJson"],
  PlatformSensitiveTheme: ["aliasesJson", "variantsJson", "synonymsJson"],
};

function detectProvider(url) {
  const raw = String(url || "").toLowerCase();
  if (raw.startsWith("postgres") || raw.startsWith("postgresql")) return "postgresql";
  if (raw.startsWith("file:") || raw.startsWith("sqlite:")) return "sqlite";
  return "unknown";
}

async function fetchColumns({ prisma, provider, tableName }) {
  if (provider === "postgresql") {
    const rows = await prisma.$queryRawUnsafe(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1`,
      tableName
    );
    return new Set((Array.isArray(rows) ? rows : []).map((row) => String(row.column_name || "")));
  }

  if (provider === "sqlite") {
    const rows = await prisma.$queryRawUnsafe(`PRAGMA table_info("${tableName}")`);
    return new Set((Array.isArray(rows) ? rows : []).map((row) => String(row.name || "")));
  }

  throw new Error(`Unsupported DATABASE_URL provider for column verification: ${provider}`);
}

async function main() {
  const provider = detectProvider(process.env.DATABASE_URL);
  const prisma = new PrismaClient();

  try {
    const missing = [];
    for (const [tableName, columns] of Object.entries(REQUIRED)) {
      const existing = await fetchColumns({ prisma, provider, tableName });
      columns.forEach((column) => {
        if (!existing.has(column)) {
          missing.push(`${tableName}.${column}`);
        }
      });
    }

    if (missing.length > 0) {
      console.error("[db-init] Missing required lexical-extension columns:", missing.join(", "));
      console.error("[db-init] Please ensure Prisma migrations are fully applied.");
      process.exit(1);
    }

    console.log("[db-init] verify-required-columns: OK");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("[db-init] verify-required-columns failed", error);
  process.exit(1);
});
