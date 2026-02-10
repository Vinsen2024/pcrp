CREATE INDEX IF NOT EXISTS "MachineReviewFinding_normalizationJson_gin_idx"
  ON "MachineReviewFinding"
  USING GIN ("normalizationJson" jsonb_path_ops);
