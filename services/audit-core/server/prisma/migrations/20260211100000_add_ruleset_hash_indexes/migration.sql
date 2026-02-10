-- CreateIndex
CREATE INDEX "MachineReviewJob_rulesetHash_idx" ON "MachineReviewJob"("rulesetHash");

-- CreateIndex
CREATE INDEX "MachineReviewFinding_rulesetHash_idx" ON "MachineReviewFinding"("rulesetHash");

-- CreateIndex
CREATE INDEX "MachineReviewFinding_jobId_rulesetHash_idx" ON "MachineReviewFinding"("jobId", "rulesetHash");
