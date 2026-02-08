-- CreateTable
CREATE TABLE "PlatformSensitiveLibraryTerm" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "term" TEXT NOT NULL,
    "language" TEXT DEFAULT 'EN',
    "dimension" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "PlatformSensitiveLibraryCooccurrence" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "anchor" TEXT NOT NULL,
    "companionsJson" TEXT NOT NULL,
    "slop" INTEGER NOT NULL DEFAULT 60,
    "level" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "PlatformSensitiveLibraryRelease" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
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
    CONSTRAINT "PlatformSensitiveLibraryRelease_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PlatformSensitiveEntity" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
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
CREATE TABLE "PlatformSensitiveTheme" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "level" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "PlatformSensitiveListGroup" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "listType" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "PlatformSensitiveListItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "groupId" INTEGER NOT NULL,
    "matchType" TEXT NOT NULL DEFAULT 'ISBN',
    "matchValue" TEXT NOT NULL,
    "reason" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PlatformSensitiveListItem_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "PlatformSensitiveListGroup" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "PlatformSensitiveLibraryTerm_term_idx" ON "PlatformSensitiveLibraryTerm"("term");

-- CreateIndex
CREATE INDEX "PlatformSensitiveLibraryTerm_category_idx" ON "PlatformSensitiveLibraryTerm"("dimension");

-- CreateIndex
CREATE INDEX "PlatformSensitiveLibraryTerm_enabled_idx" ON "PlatformSensitiveLibraryTerm"("enabled");

-- CreateIndex
CREATE INDEX "PlatformSensitiveLibraryCooccurrence_anchor_idx" ON "PlatformSensitiveLibraryCooccurrence"("anchor");

-- CreateIndex
CREATE INDEX "PlatformSensitiveLibraryCooccurrence_enabled_idx" ON "PlatformSensitiveLibraryCooccurrence"("enabled");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSensitiveLibraryRelease_configVersion_key" ON "PlatformSensitiveLibraryRelease"("configVersion");

-- CreateIndex
CREATE INDEX "PlatformSensitiveLibraryRelease_status_publishedAt_idx" ON "PlatformSensitiveLibraryRelease"("status", "publishedAt");

-- CreateIndex
CREATE INDEX "PlatformSensitiveLibraryRelease_isActive_publishedAt_idx" ON "PlatformSensitiveLibraryRelease"("isActive", "publishedAt");

-- CreateIndex
CREATE INDEX "PlatformSensitiveEntity_type_enabled_idx" ON "PlatformSensitiveEntity"("type", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSensitiveEntity_type_name_key" ON "PlatformSensitiveEntity"("type", "name");

-- CreateIndex
CREATE INDEX "PlatformSensitiveTheme_enabled_idx" ON "PlatformSensitiveTheme"("enabled");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSensitiveTheme_code_key" ON "PlatformSensitiveTheme"("code");

-- CreateIndex
CREATE INDEX "PlatformSensitiveListGroup_listType_enabled_idx" ON "PlatformSensitiveListGroup"("listType", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSensitiveListGroup_listType_name_key" ON "PlatformSensitiveListGroup"("listType", "name");

-- CreateIndex
CREATE INDEX "PlatformSensitiveListItem_matchType_matchValue_enabled_idx" ON "PlatformSensitiveListItem"("matchType", "matchValue", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSensitiveListItem_groupId_matchType_matchValue_key" ON "PlatformSensitiveListItem"("groupId", "matchType", "matchValue");
