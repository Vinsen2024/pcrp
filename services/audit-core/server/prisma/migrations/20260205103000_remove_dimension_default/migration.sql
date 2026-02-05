PRAGMA foreign_keys=OFF;

CREATE TABLE "new_SensitiveLibraryTerm" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "tenantId" INTEGER NOT NULL,
    "term" TEXT NOT NULL,
    "language" TEXT DEFAULT 'EN',
    "category" TEXT NOT NULL,
    "dimension" TEXT NOT NULL,
    "reasonCode" TEXT,
    "level" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_SensitiveLibraryTerm" ("id","tenantId","term","language","category","dimension","reasonCode","level","enabled","createdAt","updatedAt")
SELECT "id","tenantId","term","language","category","dimension","reasonCode","level","enabled","createdAt","updatedAt" FROM "SensitiveLibraryTerm";
DROP TABLE "SensitiveLibraryTerm";
ALTER TABLE "new_SensitiveLibraryTerm" RENAME TO "SensitiveLibraryTerm";
CREATE INDEX "SensitiveLibraryTerm_term_idx" ON "SensitiveLibraryTerm"("term");
CREATE INDEX "SensitiveLibraryTerm_category_idx" ON "SensitiveLibraryTerm"("category");
CREATE INDEX "SensitiveLibraryTerm_tenantId_enabled_idx" ON "SensitiveLibraryTerm"("tenantId", "enabled");

CREATE TABLE "new_PlatformSensitiveLibraryTerm" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "term" TEXT NOT NULL,
    "language" TEXT DEFAULT 'EN',
    "category" TEXT NOT NULL,
    "dimension" TEXT NOT NULL,
    "reasonCode" TEXT,
    "level" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_PlatformSensitiveLibraryTerm" ("id","term","language","category","dimension","reasonCode","level","enabled","createdAt","updatedAt")
SELECT "id","term","language","category","dimension","reasonCode","level","enabled","createdAt","updatedAt" FROM "PlatformSensitiveLibraryTerm";
DROP TABLE "PlatformSensitiveLibraryTerm";
ALTER TABLE "new_PlatformSensitiveLibraryTerm" RENAME TO "PlatformSensitiveLibraryTerm";
CREATE INDEX "PlatformSensitiveLibraryTerm_term_idx" ON "PlatformSensitiveLibraryTerm"("term");
CREATE INDEX "PlatformSensitiveLibraryTerm_category_idx" ON "PlatformSensitiveLibraryTerm"("category");
CREATE INDEX "PlatformSensitiveLibraryTerm_enabled_idx" ON "PlatformSensitiveLibraryTerm"("enabled");

CREATE TABLE "new_SensitiveEntity" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "tenantId" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "aliasesJson" TEXT,
    "dimension" TEXT NOT NULL,
    "reasonCode" TEXT,
    "level" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_SensitiveEntity" ("id","tenantId","type","name","aliasesJson","dimension","reasonCode","level","enabled","createdBy","createdAt","updatedAt")
SELECT "id","tenantId","type","name","aliasesJson","dimension","reasonCode","level","enabled","createdBy","createdAt","updatedAt" FROM "SensitiveEntity";
DROP TABLE "SensitiveEntity";
ALTER TABLE "new_SensitiveEntity" RENAME TO "SensitiveEntity";
CREATE INDEX "SensitiveEntity_tenantId_type_enabled_idx" ON "SensitiveEntity"("tenantId", "type", "enabled");
CREATE UNIQUE INDEX "SensitiveEntity_tenantId_type_name_key" ON "SensitiveEntity"("tenantId", "type", "name");

CREATE TABLE "new_PlatformSensitiveEntity" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "type" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "aliasesJson" TEXT,
    "dimension" TEXT NOT NULL,
    "reasonCode" TEXT,
    "level" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_PlatformSensitiveEntity" ("id","type","name","aliasesJson","dimension","reasonCode","level","enabled","createdBy","createdAt","updatedAt")
SELECT "id","type","name","aliasesJson","dimension","reasonCode","level","enabled","createdBy","createdAt","updatedAt" FROM "PlatformSensitiveEntity";
DROP TABLE "PlatformSensitiveEntity";
ALTER TABLE "new_PlatformSensitiveEntity" RENAME TO "PlatformSensitiveEntity";
CREATE INDEX "PlatformSensitiveEntity_type_enabled_idx" ON "PlatformSensitiveEntity"("type", "enabled");
CREATE UNIQUE INDEX "PlatformSensitiveEntity_type_name_key" ON "PlatformSensitiveEntity"("type", "name");

CREATE TABLE "new_SensitiveTheme" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "tenantId" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "dimension" TEXT NOT NULL,
    "reasonCode" TEXT,
    "level" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_SensitiveTheme" ("id","tenantId","code","name","description","dimension","reasonCode","level","enabled","createdBy","createdAt","updatedAt")
SELECT "id","tenantId","code","name","description","dimension","reasonCode","level","enabled","createdBy","createdAt","updatedAt" FROM "SensitiveTheme";
DROP TABLE "SensitiveTheme";
ALTER TABLE "new_SensitiveTheme" RENAME TO "SensitiveTheme";
CREATE INDEX "SensitiveTheme_tenantId_enabled_idx" ON "SensitiveTheme"("tenantId", "enabled");
CREATE UNIQUE INDEX "SensitiveTheme_tenantId_code_key" ON "SensitiveTheme"("tenantId", "code");

CREATE TABLE "new_PlatformSensitiveTheme" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "dimension" TEXT NOT NULL,
    "reasonCode" TEXT,
    "level" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_PlatformSensitiveTheme" ("id","code","name","description","dimension","reasonCode","level","enabled","createdBy","createdAt","updatedAt")
SELECT "id","code","name","description","dimension","reasonCode","level","enabled","createdBy","createdAt","updatedAt" FROM "PlatformSensitiveTheme";
DROP TABLE "PlatformSensitiveTheme";
ALTER TABLE "new_PlatformSensitiveTheme" RENAME TO "PlatformSensitiveTheme";
CREATE INDEX "PlatformSensitiveTheme_enabled_idx" ON "PlatformSensitiveTheme"("enabled");
CREATE UNIQUE INDEX "PlatformSensitiveTheme_code_key" ON "PlatformSensitiveTheme"("code");

PRAGMA foreign_keys=ON;
