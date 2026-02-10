-- AlterTable
ALTER TABLE "MachineReviewJob"
ADD COLUMN "effectiveAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "rulesetHash" VARCHAR(64);

-- AlterTable
ALTER TABLE "MachineReviewFinding"
ADD COLUMN "ruleId" VARCHAR(128),
ADD COLUMN "ruleType" VARCHAR(32),
ADD COLUMN "rulesetHash" VARCHAR(64);
