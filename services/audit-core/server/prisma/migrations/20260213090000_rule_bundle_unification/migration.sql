-- Unified RuleBundle runtime configuration
CREATE TABLE "RuleBundle" (
  "id" UUID NOT NULL,
  "tenantId" INTEGER NOT NULL,
  "version" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
  "isActive" BOOLEAN NOT NULL DEFAULT false,
  "note" TEXT,
  "fingerprint" VARCHAR(64) NOT NULL,
  "payloadJson" JSONB NOT NULL,
  "createdBy" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "publishedAt" TIMESTAMP(3),
  CONSTRAINT "RuleBundle_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RuleBundle_tenantId_version_key" ON "RuleBundle"("tenantId", "version");
CREATE INDEX "RuleBundle_tenantId_isActive_createdAt_idx" ON "RuleBundle"("tenantId", "isActive", "createdAt");
CREATE INDEX "RuleBundle_tenantId_createdAt_idx" ON "RuleBundle"("tenantId", "createdAt");

ALTER TABLE "MachineReviewJob"
  ADD COLUMN "tenantId" INTEGER,
  ADD COLUMN "bundleId" UUID;
CREATE INDEX "MachineReviewJob_tenantId_createdAt_idx" ON "MachineReviewJob"("tenantId", "createdAt");
CREATE INDEX "MachineReviewJob_bundleId_idx" ON "MachineReviewJob"("bundleId");

ALTER TABLE "MachineReviewFinding"
  ADD COLUMN "tenantId" INTEGER,
  ADD COLUMN "bundleId" UUID;
CREATE INDEX "MachineReviewFinding_tenantId_taskId_createdAt_idx" ON "MachineReviewFinding"("tenantId", "taskId", "createdAt");
CREATE INDEX "MachineReviewFinding_bundleId_idx" ON "MachineReviewFinding"("bundleId");

ALTER TABLE "RiskSignal"
  ADD COLUMN "tenantId" INTEGER,
  ADD COLUMN "bundleId" UUID;
CREATE INDEX "RiskSignal_tenantId_createdAt_idx" ON "RiskSignal"("tenantId", "createdAt");
CREATE INDEX "RiskSignal_bundleId_idx" ON "RiskSignal"("bundleId");
