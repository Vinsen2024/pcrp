-- AlterTable
ALTER TABLE "SensitiveLibraryRelease" ADD COLUMN "entitiesJson" TEXT;
ALTER TABLE "SensitiveLibraryRelease" ADD COLUMN "themesJson" TEXT;

-- CreateTable
CREATE TABLE "SensitiveEntity" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "tenantId" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "aliasesJson" TEXT,
    "level" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "SensitiveTheme" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "tenantId" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "level" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE INDEX "SensitiveEntity_tenantId_type_enabled_idx" ON "SensitiveEntity"("tenantId", "type", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveEntity_tenantId_type_name_key" ON "SensitiveEntity"("tenantId", "type", "name");

-- CreateIndex
CREATE INDEX "SensitiveTheme_tenantId_enabled_idx" ON "SensitiveTheme"("tenantId", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveTheme_tenantId_code_key" ON "SensitiveTheme"("tenantId", "code");
