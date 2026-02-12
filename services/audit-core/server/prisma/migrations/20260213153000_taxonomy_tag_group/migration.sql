CREATE TABLE "SensitiveTag" (
  "id" UUID PRIMARY KEY,
  "tenantId" INTEGER NOT NULL,
  "key" TEXT,
  "name" TEXT NOT NULL,
  "category" TEXT,
  "description" TEXT,
  "status" TEXT NOT NULL DEFAULT 'ENABLED',
  "createdBy" INTEGER,
  "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "SensitiveTag_tenant_name" ON "SensitiveTag"("tenantId","name");
CREATE UNIQUE INDEX "SensitiveTag_tenant_key" ON "SensitiveTag"("tenantId","key");
CREATE INDEX "SensitiveTag_tenant_status_createdAt" ON "SensitiveTag"("tenantId","status","createdAt");

CREATE TABLE "SensitiveGroup" (
  "id" UUID PRIMARY KEY,
  "tenantId" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "status" TEXT NOT NULL DEFAULT 'ENABLED',
  "createdBy" INTEGER,
  "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "SensitiveGroup_tenant_name" ON "SensitiveGroup"("tenantId","name");
CREATE INDEX "SensitiveGroup_tenant_status_createdAt" ON "SensitiveGroup"("tenantId","status","createdAt");

CREATE TABLE "SensitiveTermTag" (
  "id" SERIAL PRIMARY KEY,
  "tenantId" INTEGER NOT NULL,
  "termId" INTEGER NOT NULL,
  "tagId" UUID NOT NULL
);
CREATE UNIQUE INDEX "SensitiveTermTag_unique" ON "SensitiveTermTag"("tenantId","termId","tagId");
CREATE INDEX "SensitiveTermTag_tenant_tag" ON "SensitiveTermTag"("tenantId","tagId");

CREATE TABLE "SensitiveTermGroup" (
  "id" SERIAL PRIMARY KEY,
  "tenantId" INTEGER NOT NULL,
  "termId" INTEGER NOT NULL,
  "groupId" UUID NOT NULL
);
CREATE UNIQUE INDEX "SensitiveTermGroup_unique" ON "SensitiveTermGroup"("tenantId","termId","groupId");
CREATE INDEX "SensitiveTermGroup_tenant_group" ON "SensitiveTermGroup"("tenantId","groupId");

CREATE TABLE "SensitiveEntityTag" (
  "id" SERIAL PRIMARY KEY,
  "tenantId" INTEGER NOT NULL,
  "entityId" INTEGER NOT NULL,
  "tagId" UUID NOT NULL,
  UNIQUE ("tenantId","entityId","tagId")
);
CREATE TABLE "SensitiveEntityGroup" (
  "id" SERIAL PRIMARY KEY,
  "tenantId" INTEGER NOT NULL,
  "entityId" INTEGER NOT NULL,
  "groupId" UUID NOT NULL,
  UNIQUE ("tenantId","entityId","groupId")
);
CREATE TABLE "SensitiveThemeTag" (
  "id" SERIAL PRIMARY KEY,
  "tenantId" INTEGER NOT NULL,
  "themeId" INTEGER NOT NULL,
  "tagId" UUID NOT NULL,
  UNIQUE ("tenantId","themeId","tagId")
);
CREATE TABLE "SensitiveThemeGroup" (
  "id" SERIAL PRIMARY KEY,
  "tenantId" INTEGER NOT NULL,
  "themeId" INTEGER NOT NULL,
  "groupId" UUID NOT NULL,
  UNIQUE ("tenantId","themeId","groupId")
);
CREATE TABLE "SensitiveCooccurrenceTag" (
  "id" SERIAL PRIMARY KEY,
  "tenantId" INTEGER NOT NULL,
  "cooccurrenceId" INTEGER NOT NULL,
  "tagId" UUID NOT NULL,
  UNIQUE ("tenantId","cooccurrenceId","tagId")
);
CREATE TABLE "SensitiveCooccurrenceGroup" (
  "id" SERIAL PRIMARY KEY,
  "tenantId" INTEGER NOT NULL,
  "cooccurrenceId" INTEGER NOT NULL,
  "groupId" UUID NOT NULL,
  UNIQUE ("tenantId","cooccurrenceId","groupId")
);
