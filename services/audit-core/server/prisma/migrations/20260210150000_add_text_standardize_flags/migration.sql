ALTER TABLE "MachineReviewConfig"
  ADD COLUMN "textStandardizeEnableNFKC" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "textStandardizeEnableHansConversion" BOOLEAN NOT NULL DEFAULT false;
