-- AlterTable
ALTER TABLE "SensitiveLibraryRelease" ADD COLUMN "listsJson" TEXT;

-- CreateTable
CREATE TABLE "SensitiveListGroup" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "tenantId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "listType" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "SensitiveListItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "tenantId" INTEGER NOT NULL,
    "groupId" INTEGER NOT NULL,
    "matchType" TEXT NOT NULL DEFAULT 'ISBN',
    "matchValue" TEXT NOT NULL,
    "reason" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SensitiveListItem_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "SensitiveListGroup" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ReviewDecisionEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "tenantId" INTEGER NOT NULL,
    "bookId" INTEGER NOT NULL,
    "taskId" INTEGER,
    "kind" TEXT NOT NULL,
    "listType" TEXT NOT NULL,
    "groupId" INTEGER,
    "groupName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "configVersion" TEXT NOT NULL,
    "occurredAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "detailsJson" TEXT
);

-- CreateIndex
CREATE INDEX "SensitiveListGroup_tenantId_listType_enabled_idx" ON "SensitiveListGroup"("tenantId", "listType", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveListGroup_tenantId_listType_name_key" ON "SensitiveListGroup"("tenantId", "listType", "name");

-- CreateIndex
CREATE INDEX "SensitiveListItem_tenantId_matchType_matchValue_enabled_idx" ON "SensitiveListItem"("tenantId", "matchType", "matchValue", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveListItem_tenantId_groupId_matchType_matchValue_key" ON "SensitiveListItem"("tenantId", "groupId", "matchType", "matchValue");

-- CreateIndex
CREATE INDEX "ReviewDecisionEvent_tenantId_bookId_kind_occurredAt_idx" ON "ReviewDecisionEvent"("tenantId", "bookId", "kind", "occurredAt");

-- CreateIndex
CREATE INDEX "ReviewDecisionEvent_tenantId_taskId_kind_occurredAt_idx" ON "ReviewDecisionEvent"("tenantId", "taskId", "kind", "occurredAt");
