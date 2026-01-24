-- CreateTable
CREATE TABLE "BookAsset" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tenantId" INTEGER NOT NULL,
    "bookId" TEXT NOT NULL,
    "bookVersion" TEXT,
    "taskId" INTEGER,
    "role" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "storageKey" TEXT,
    "width" INTEGER,
    "height" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdBy" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "replacedById" TEXT,
    CONSTRAINT "BookAsset_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "ReviewTask" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AssetAnnotation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "assetId" TEXT NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "label" TEXT,
    "bbox" TEXT NOT NULL,
    "note" TEXT,
    "createdBy" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AssetAnnotation_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "BookAsset" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AssetRecognitionJob" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "assetId" TEXT NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "provider" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "errorMessage" TEXT,
    "resultJson" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "AssetRecognitionJob_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "BookAsset" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RiskFact" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tenantId" INTEGER NOT NULL,
    "bookId" TEXT NOT NULL,
    "bookVersion" TEXT,
    "taskId" INTEGER,
    "source" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "level" TEXT,
    "termMain" TEXT,
    "termCompanions" TEXT,
    "locationJson" TEXT NOT NULL,
    "evidenceJson" TEXT,
    "explainJson" TEXT,
    "createdBy" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RiskFact_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "ReviewTask" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "BookAsset_tenantId_bookId_idx" ON "BookAsset"("tenantId", "bookId");

-- CreateIndex
CREATE INDEX "BookAsset_taskId_idx" ON "BookAsset"("taskId");

-- CreateIndex
CREATE INDEX "BookAsset_role_type_idx" ON "BookAsset"("role", "type");

-- CreateIndex
CREATE INDEX "AssetAnnotation_assetId_idx" ON "AssetAnnotation"("assetId");

-- CreateIndex
CREATE INDEX "AssetRecognitionJob_assetId_provider_status_idx" ON "AssetRecognitionJob"("assetId", "provider", "status");

-- CreateIndex
CREATE INDEX "RiskFact_taskId_idx" ON "RiskFact"("taskId");

-- CreateIndex
CREATE INDEX "RiskFact_bookId_idx" ON "RiskFact"("bookId");
