CREATE TABLE IF NOT EXISTS "RuleSelectorMigrationLog" (
  "id" SERIAL PRIMARY KEY,
  "tenantId" INTEGER NOT NULL,
  "ruleId" TEXT NOT NULL,
  "migrationLabel" TEXT NOT NULL,
  "dryRun" BOOLEAN NOT NULL DEFAULT true,
  "changesJson" JSONB,
  "problemsJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "RuleSelectorMigrationLog_tenantId_createdAt_idx"
  ON "RuleSelectorMigrationLog"("tenantId", "createdAt");
CREATE INDEX IF NOT EXISTS "RuleSelectorMigrationLog_ruleId_createdAt_idx"
  ON "RuleSelectorMigrationLog"("ruleId", "createdAt");

CREATE TABLE IF NOT EXISTS "MachineReviewDataQuarantine" (
  "id" SERIAL PRIMARY KEY,
  "tenantId" INTEGER,
  "recordType" TEXT NOT NULL,
  "recordId" INTEGER NOT NULL,
  "reason" TEXT NOT NULL,
  "payloadJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "MachineReviewDataQuarantine_recordType_recordId_idx"
  ON "MachineReviewDataQuarantine"("recordType", "recordId");
CREATE INDEX IF NOT EXISTS "MachineReviewDataQuarantine_tenantId_createdAt_idx"
  ON "MachineReviewDataQuarantine"("tenantId", "createdAt");
