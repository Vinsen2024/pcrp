-- CreateTable
CREATE TABLE "MachineReviewRuleDraft" (
    "tenantId" INTEGER NOT NULL,
    "id" TEXT NOT NULL,
    "ruleType" TEXT NOT NULL,
    "ruleTrack" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "payloadJson" JSONB,
    "createdBy" INTEGER,
    "updatedBy" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastPublishedAt" TIMESTAMP(3),
    "publishedRulesetHash" VARCHAR(64),

    CONSTRAINT "MachineReviewRuleDraft_pkey" PRIMARY KEY ("tenantId","id")
);

-- CreateIndex
CREATE INDEX "MachineReviewRuleDraft_tenantId_status_idx" ON "MachineReviewRuleDraft"("tenantId", "status");

-- CreateIndex
CREATE INDEX "MachineReviewRuleDraft_tenantId_ruleType_idx" ON "MachineReviewRuleDraft"("tenantId", "ruleType");
