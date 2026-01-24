import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { createSensitiveListRepo } from "../src/infrastructure/persistence/prisma/sensitiveListRepo.prisma.js";
import { createSensitiveLibraryRepo } from "../src/infrastructure/persistence/prisma/sensitiveLibraryRepo.prisma.js";

const REQUIRED_TABLES = ["SensitiveListGroup", "SensitiveListItem", "SensitiveLibraryRelease"];
const EXIT_MISSING_DB_URL = 2;
const EXIT_SCHEMA_MISSING = 3;
const EXIT_ASSERT_FAILED = 1;

function maskDatabaseUrl(rawUrl) {
  const url = String(rawUrl || "").trim();
  if (!url) return "";
  if (url.startsWith("file:")) {
    const filePart = url.slice("file:".length);
    const fileName = filePart.split(/[\\/]/).filter(Boolean).pop() || filePart || "dev.db";
    return `file:./${fileName}`;
  }
  try {
    const parsed = new URL(url);
    const host = parsed.host || parsed.hostname || "unknown-host";
    const dbName = parsed.pathname.split("/").filter(Boolean).pop();
    return dbName ? `${parsed.protocol}//${host}/${dbName}` : `${parsed.protocol}//${host}`;
  } catch (_error) {
    return url.length > 80 ? `${url.slice(0, 77)}...` : url;
  }
}

function detectDbType(rawUrl) {
  const url = String(rawUrl || "").toLowerCase();
  if (url.startsWith("file:") || url.endsWith(".db") || url.includes("sqlite")) return "sqlite";
  if (url.startsWith("postgres:") || url.startsWith("postgresql:")) return "postgres";
  return "unknown";
}

async function tableExists(prisma, tableName, dbType) {
  if (dbType === "sqlite") {
    const rows = await prisma.$queryRawUnsafe(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ? LIMIT 1",
      tableName,
    );
    return Array.isArray(rows) && rows.length > 0;
  }
  const rows = await prisma.$queryRawUnsafe(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = $1 LIMIT 1",
    tableName,
  );
  return Array.isArray(rows) && rows.length > 0;
}

async function assertSchemaReady(prisma, dbType) {
  const missing = [];
  for (const table of REQUIRED_TABLES) {
    // eslint-disable-next-line no-await-in-loop
    const exists = await tableExists(prisma, table, dbType);
    if (!exists) missing.push(table);
  }
  if (missing.length === 0) return;
  console.error("DB schema missing. Run migrate deploy/dev in services/audit-core/server");
  console.error(`Missing tables: ${missing.join(", ")}`);
  console.error("Suggested commands:");
  console.error("- npm run prisma:migrate -w services/audit-core/server");
  console.error("- npx prisma migrate dev --schema services/audit-core/server/prisma/schema.prisma");
  process.exit(EXIT_SCHEMA_MISSING);
}

function hasDryRunFlag(argv) {
  return argv.includes("--dry") || argv.includes("--dry-run");
}

function buildRunTag(stamp) {
  return `ASSERT_LISTS_SNAPSHOT_${stamp}`;
}

async function runAssertion(prisma) {
  const stamp = Date.now();
  const tag = buildRunTag(stamp);
  const listRepo = createSensitiveListRepo(prisma);
  const libraryRepo = createSensitiveLibraryRepo(prisma);

  let tenantId = null;
  let adminUserId = null;
  let releaseId = null;

  try {
    const tenant = await prisma.tenant.create({
      data: {
        code: `${tag}_TENANT`,
        name: "DEV_ASSERT",
        shortName: tag,
        contactName: tag,
        contactEmail: `${tag.toLowerCase()}@example.com`,
      },
    });
    tenantId = tenant.id;

    const adminUser = await prisma.user.create({
      data: {
        username: `${tag}_ADMIN`,
        displayName: "ASSERT_ADMIN",
        passwordHash: `assert-${stamp}`,
        role: "ADMIN",
        tenantId,
      },
    });
    adminUserId = adminUser.id;

    const whiteGroup = await listRepo.createGroup({
      tenantId,
      data: { name: `${tag}_WHITE`, listType: "WHITE", enabled: true, createdBy: adminUserId },
    });

    const blackGroupDisabled = await listRepo.createGroup({
      tenantId,
      data: { name: `${tag}_BLACK_DISABLED`, listType: "BLACK", enabled: false, createdBy: adminUserId },
    });

    const enabledItem = await listRepo.createItem({
      tenantId,
      data: {
        groupId: whiteGroup.id,
        matchType: "ISBN",
        matchValue: `${tag}_ENABLED_ISBN`,
        reason: "enabled item",
        enabled: true,
      },
    });

    await listRepo.createItem({
      tenantId,
      data: {
        groupId: whiteGroup.id,
        matchType: "ISBN",
        matchValue: `${tag}_DISABLED_ISBN`,
        reason: "disabled item",
        enabled: false,
      },
    });

    await listRepo.createItem({
      tenantId,
      data: {
        groupId: blackGroupDisabled.id,
        matchType: "ISBN",
        matchValue: `${tag}_BLACK_DISABLED_ISBN`,
        reason: "disabled group item",
        enabled: true,
      },
    });

    const listsSnapshot = await listRepo.getEnabledListSnapshot(tenantId);

    assert(listsSnapshot.groups.length === 1, "expected only enabled group in snapshot");
    assert(listsSnapshot.items.length === 1, "expected only enabled item in snapshot");
    assert(listsSnapshot.groups[0].groupName === whiteGroup.name, "snapshot groupName should be frozen");

    const draft = await libraryRepo.createDraftRelease();
    const published = await libraryRepo.publishDraftRelease({
      draftId: draft.id,
      publishedById: adminUserId,
      configVersion: `${tag}_CONFIG`,
      snapshot: { terms: [], cooccurrences: [], lists: listsSnapshot },
    });
    releaseId = published?.id || null;

    const releaseRow = await prisma.sensitiveLibraryRelease.findUnique({ where: { id: releaseId } });
    const listsJson = JSON.parse(releaseRow?.listsJson || "{}");
    const groups = Array.isArray(listsJson.groups) ? listsJson.groups : [];
    const items = Array.isArray(listsJson.items) ? listsJson.items : [];

    assert(groups.length === 1, "listsJson should include only enabled group");
    assert(items.length === 1, "listsJson should include only enabled item");
    assert(groups[0].groupName === whiteGroup.name, "listsJson groupName should match snapshot name");
    assert(items[0].id === enabledItem.id, "listsJson should include enabled item id");

    console.log("lists snapshot assertion passed");
  } finally {
    try {
      if (releaseId != null) {
        await prisma.sensitiveLibraryRelease.deleteMany({ where: { id: releaseId } });
      }
    } catch (error) {
      console.error("cleanup warning: failed to remove release", error);
    }
    try {
      if (tenantId != null) {
        await prisma.sensitiveListItem.deleteMany({ where: { tenantId } });
        await prisma.sensitiveListGroup.deleteMany({ where: { tenantId } });
        await prisma.user.deleteMany({ where: { tenantId } });
        await prisma.tenant.deleteMany({ where: { id: tenantId } });
      }
    } catch (error) {
      console.error("cleanup warning: failed to remove tenant data", error);
    }
  }
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("DATABASE_URL is required.");
    console.error("Run: DATABASE_URL=... node services/audit-core/scripts/assert_lists_snapshot.mjs");
    process.exit(EXIT_MISSING_DB_URL);
  }

  const dbType = detectDbType(databaseUrl);
  console.log(`Using DATABASE_URL: ${maskDatabaseUrl(databaseUrl)}`);

  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });

  try {
    await assertSchemaReady(prisma, dbType);

    if (hasDryRunFlag(process.argv.slice(2))) {
      console.log("--dry detected: schema check passed, skipping data assertion.");
      return;
    }

    await runAssertion(prisma);
  } catch (error) {
    console.error("lists snapshot assertion failed:");
    console.error(error);
    process.exit(EXIT_ASSERT_FAILED);
  } finally {
    await prisma.$disconnect();
  }
}

main();
