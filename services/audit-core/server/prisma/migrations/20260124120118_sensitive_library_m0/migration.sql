-- CreateTable
CREATE TABLE "SensitiveLibraryTerm" (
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
CREATE TABLE "SensitiveLibraryCooccurrence" (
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
CREATE TABLE "SensitiveLibraryRelease" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "configVersion" TEXT,
    "termsJson" TEXT,
    "cooccurrencesJson" TEXT,
    "publishedAt" DATETIME,
    "publishedById" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SensitiveLibraryRelease_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "SensitiveLibraryTerm_term_idx" ON "SensitiveLibraryTerm"("term");

-- CreateIndex
CREATE INDEX "SensitiveLibraryTerm_category_idx" ON "SensitiveLibraryTerm"("dimension");

-- CreateIndex
CREATE INDEX "SensitiveLibraryTerm_enabled_idx" ON "SensitiveLibraryTerm"("enabled");

-- CreateIndex
CREATE INDEX "SensitiveLibraryCooccurrence_anchor_idx" ON "SensitiveLibraryCooccurrence"("anchor");

-- CreateIndex
CREATE INDEX "SensitiveLibraryCooccurrence_enabled_idx" ON "SensitiveLibraryCooccurrence"("enabled");

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveLibraryRelease_configVersion_key" ON "SensitiveLibraryRelease"("configVersion");

-- CreateIndex
CREATE INDEX "SensitiveLibraryRelease_status_publishedAt_idx" ON "SensitiveLibraryRelease"("status", "publishedAt");
