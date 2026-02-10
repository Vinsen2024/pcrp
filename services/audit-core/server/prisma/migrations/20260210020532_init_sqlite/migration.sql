/*
  Warnings:

  - Added the required column `tenantId` to the `SensitiveLibraryCooccurrence` table without a default value. This is not possible if the table is not empty.

*/
-- CreateTable
CREATE TABLE "SensitiveLibraryPending" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "tenantId" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "elementType" TEXT NOT NULL,
    "payloadJson" TEXT NOT NULL,
    "bindingJson" TEXT NOT NULL,
    "createdBy" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedBy" INTEGER,
    "reviewedAt" DATETIME,
    "reviewNote" TEXT
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_SensitiveLibraryCooccurrence" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "tenantId" INTEGER NOT NULL,
    "anchor" TEXT NOT NULL,
    "companionsJson" TEXT NOT NULL,
    "slop" INTEGER NOT NULL DEFAULT 60,
    "level" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_SensitiveLibraryCooccurrence" ("anchor", "companionsJson", "createdAt", "enabled", "id", "level", "slop", "updatedAt") SELECT "anchor", "companionsJson", "createdAt", "enabled", "id", "level", "slop", "updatedAt" FROM "SensitiveLibraryCooccurrence";
DROP TABLE "SensitiveLibraryCooccurrence";
ALTER TABLE "new_SensitiveLibraryCooccurrence" RENAME TO "SensitiveLibraryCooccurrence";
CREATE INDEX "SensitiveLibraryCooccurrence_anchor_idx" ON "SensitiveLibraryCooccurrence"("anchor");
CREATE INDEX "SensitiveLibraryCooccurrence_tenantId_enabled_idx" ON "SensitiveLibraryCooccurrence"("tenantId", "enabled");
CREATE TABLE "new_SensitiveLibraryRelease" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "tenantId" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "configVersion" TEXT,
    "termsJson" TEXT,
    "cooccurrencesJson" TEXT,
    "listsJson" TEXT,
    "entitiesJson" TEXT,
    "themesJson" TEXT,
    "publishedAt" DATETIME,
    "publishedById" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SensitiveLibraryRelease_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_SensitiveLibraryRelease" ("configVersion", "cooccurrencesJson", "createdAt", "entitiesJson", "id", "isActive", "listsJson", "publishedAt", "publishedById", "status", "tenantId", "termsJson", "themesJson", "updatedAt") SELECT "configVersion", "cooccurrencesJson", "createdAt", "entitiesJson", "id", "isActive", "listsJson", "publishedAt", "publishedById", "status", "tenantId", "termsJson", "themesJson", "updatedAt" FROM "SensitiveLibraryRelease";
DROP TABLE "SensitiveLibraryRelease";
ALTER TABLE "new_SensitiveLibraryRelease" RENAME TO "SensitiveLibraryRelease";
CREATE UNIQUE INDEX "SensitiveLibraryRelease_configVersion_key" ON "SensitiveLibraryRelease"("configVersion");
CREATE INDEX "SensitiveLibraryRelease_status_publishedAt_idx" ON "SensitiveLibraryRelease"("status", "publishedAt");
CREATE INDEX "SensitiveLibraryRelease_isActive_publishedAt_idx" ON "SensitiveLibraryRelease"("isActive", "publishedAt");
CREATE INDEX "SensitiveLibraryRelease_tenantId_status_publishedAt_idx" ON "SensitiveLibraryRelease"("tenantId", "status", "publishedAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "SensitiveLibraryPending_tenantId_status_idx" ON "SensitiveLibraryPending"("tenantId", "status");

-- CreateIndex
CREATE INDEX "SensitiveLibraryPending_tenantId_elementType_idx" ON "SensitiveLibraryPending"("tenantId", "elementType");

-- RedefineIndex
DROP INDEX "PlatformSensitiveLibraryTerm_category_idx";
CREATE INDEX "PlatformSensitiveLibraryTerm_dimension_idx" ON "PlatformSensitiveLibraryTerm"("dimension");

-- RedefineIndex
DROP INDEX "SensitiveLibraryTerm_category_idx";
CREATE INDEX "SensitiveLibraryTerm_dimension_idx" ON "SensitiveLibraryTerm"("dimension");

-- RedefineIndex
DROP INDEX "SensitiveTerm_category_idx";
CREATE INDEX "SensitiveTerm_dimension_idx" ON "SensitiveTerm"("dimension");
