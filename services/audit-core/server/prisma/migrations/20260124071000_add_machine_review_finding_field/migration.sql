-- Add field dimension to machine review findings for risk portrait mapping
ALTER TABLE "MachineReviewFinding"
ADD COLUMN "field" TEXT;
