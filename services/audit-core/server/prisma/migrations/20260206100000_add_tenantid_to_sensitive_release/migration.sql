ALTER TABLE "SensitiveLibraryRelease" ADD COLUMN "tenantId" INTEGER NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS "SensitiveLibraryRelease_tenantId_status_publishedAt_idx"
ON "SensitiveLibraryRelease"("tenantId", "status", "publishedAt");
