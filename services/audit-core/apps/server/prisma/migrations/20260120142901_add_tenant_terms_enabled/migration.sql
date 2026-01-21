-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_TenantTerm" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "tenantId" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "TenantTerm_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_TenantTerm" ("createdAt", "id", "tenantId", "text", "updatedAt") SELECT "createdAt", "id", "tenantId", "text", "updatedAt" FROM "TenantTerm";
DROP TABLE "TenantTerm";
ALTER TABLE "new_TenantTerm" RENAME TO "TenantTerm";
CREATE INDEX "TenantTerm_tenantId_idx" ON "TenantTerm"("tenantId");
CREATE INDEX "TenantTerm_text_idx" ON "TenantTerm"("text");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
