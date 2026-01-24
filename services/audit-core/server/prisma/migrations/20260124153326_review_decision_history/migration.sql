-- AlterTable
ALTER TABLE "ReviewTask" ADD COLUMN "referenceTaskId" INTEGER;

-- CreateTable
CREATE TABLE "ReviewDecisionHistory" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "decisionId" INTEGER NOT NULL,
    "taskId" INTEGER NOT NULL,
    "bookId" INTEGER NOT NULL,
    "decisionType" TEXT NOT NULL,
    "scopeType" TEXT NOT NULL,
    "scopeCustomerIds" TEXT,
    "actionDetails" TEXT,
    "remark" TEXT,
    "operation" TEXT NOT NULL,
    "operatedBy" INTEGER NOT NULL,
    "operatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "ReviewDecisionHistory_decisionId_idx" ON "ReviewDecisionHistory"("decisionId");

-- CreateIndex
CREATE INDEX "ReviewDecisionHistory_taskId_idx" ON "ReviewDecisionHistory"("taskId");

-- CreateIndex
CREATE INDEX "ReviewDecisionHistory_bookId_idx" ON "ReviewDecisionHistory"("bookId");
