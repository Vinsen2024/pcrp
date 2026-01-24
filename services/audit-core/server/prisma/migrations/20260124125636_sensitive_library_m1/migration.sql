-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_SensitiveLibraryRelease" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "configVersion" TEXT,
    "termsJson" TEXT,
    "cooccurrencesJson" TEXT,
    "publishedAt" DATETIME,
    "publishedById" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SensitiveLibraryRelease_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_SensitiveLibraryRelease" ("configVersion", "cooccurrencesJson", "createdAt", "id", "publishedAt", "publishedById", "status", "termsJson", "updatedAt") SELECT "configVersion", "cooccurrencesJson", "createdAt", "id", "publishedAt", "publishedById", "status", "termsJson", "updatedAt" FROM "SensitiveLibraryRelease";
DROP TABLE "SensitiveLibraryRelease";
ALTER TABLE "new_SensitiveLibraryRelease" RENAME TO "SensitiveLibraryRelease";
CREATE UNIQUE INDEX "SensitiveLibraryRelease_configVersion_key" ON "SensitiveLibraryRelease"("configVersion");
CREATE INDEX "SensitiveLibraryRelease_status_publishedAt_idx" ON "SensitiveLibraryRelease"("status", "publishedAt");
CREATE INDEX "SensitiveLibraryRelease_isActive_publishedAt_idx" ON "SensitiveLibraryRelease"("isActive", "publishedAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
