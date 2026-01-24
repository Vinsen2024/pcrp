-- Add idempotency key to machine review jobs to deduplicate repeated scans
ALTER TABLE "MachineReviewJob"
ADD COLUMN "idempotencyKey" TEXT;

CREATE UNIQUE INDEX "MachineReviewJob_idempotencyKey_key"
ON "MachineReviewJob"("idempotencyKey");
