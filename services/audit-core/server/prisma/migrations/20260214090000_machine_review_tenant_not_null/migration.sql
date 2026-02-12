-- Backfill nullable tenant ids before adding NOT NULL constraints.
UPDATE "MachineReviewJob"
SET "tenantId" = 0
WHERE "tenantId" IS NULL;

UPDATE "MachineReviewFinding" f
SET "tenantId" = j."tenantId"
FROM "MachineReviewJob" j
WHERE f."tenantId" IS NULL
  AND f."jobId" = j."id";

UPDATE "MachineReviewFinding"
SET "tenantId" = 0
WHERE "tenantId" IS NULL;

UPDATE "RiskSignal"
SET "tenantId" = 0
WHERE "tenantId" IS NULL;

ALTER TABLE "MachineReviewJob"
ALTER COLUMN "tenantId" SET NOT NULL;

ALTER TABLE "MachineReviewFinding"
ALTER COLUMN "tenantId" SET NOT NULL;

ALTER TABLE "RiskSignal"
ALTER COLUMN "tenantId" SET NOT NULL;

CREATE INDEX IF NOT EXISTS "MachineReviewJob_tenantId_bundleId_taskId_idx"
  ON "MachineReviewJob"("tenantId", "bundleId", "taskId");

CREATE INDEX IF NOT EXISTS "MachineReviewFinding_tenantId_bundleId_jobId_idx"
  ON "MachineReviewFinding"("tenantId", "bundleId", "jobId");

CREATE INDEX IF NOT EXISTS "RiskSignal_tenantId_bundleId_recordId_idx"
  ON "RiskSignal"("tenantId", "bundleId", "recordId");
