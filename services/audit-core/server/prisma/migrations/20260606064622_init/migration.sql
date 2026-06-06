-- CreateTable
CREATE TABLE "Customer" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Book" (
    "id" SERIAL NOT NULL,
    "isbn" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "author" TEXT,
    "subtitle" TEXT,
    "translatedTitle" TEXT,
    "editor" TEXT,
    "translator" TEXT,
    "publisher" TEXT,
    "publishDate" TEXT,
    "language" TEXT,
    "publishCountry" TEXT,
    "dimension" TEXT,
    "subject" TEXT,
    "audience" TEXT,
    "summary" TEXT,
    "authorIntro" TEXT,
    "catalog" TEXT,
    "otherInfo" TEXT,
    "binding" TEXT,
    "edition" TEXT,
    "pages" TEXT,
    "size" TEXT,
    "weight" TEXT,
    "price" TEXT,
    "coverUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Book_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" SERIAL NOT NULL,
    "source" TEXT NOT NULL,
    "orderNo" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderItem" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "isbn" TEXT NOT NULL,
    "qty" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewTask" (
    "id" SERIAL NOT NULL,
    "taskType" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "isbn" TEXT NOT NULL,
    "bookId" INTEGER,
    "customerId" INTEGER,
    "referenceTaskId" INTEGER,
    "machineResult" TEXT,
    "usePlatformData" BOOLEAN NOT NULL DEFAULT false,
    "orderItemId" INTEGER,
    "lockedBy" TEXT,
    "lockedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewRecord" (
    "id" SERIAL NOT NULL,
    "taskId" INTEGER NOT NULL,
    "isbn" TEXT NOT NULL,
    "machineResult" TEXT,
    "humanResult" TEXT NOT NULL,
    "decision" TEXT,
    "sensitiveReason" TEXT,
    "sensitiveTerms" TEXT,
    "sensitiveEntities" TEXT,
    "sensitiveTopics" TEXT,
    "handleActions" TEXT,
    "passType" TEXT NOT NULL,
    "remark" TEXT,
    "reviewer" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewDecision" (
    "id" SERIAL NOT NULL,
    "taskId" INTEGER NOT NULL,
    "bookId" INTEGER NOT NULL,
    "decisionType" TEXT NOT NULL,
    "scopeType" TEXT NOT NULL,
    "scopeCustomerIds" TEXT,
    "actionDetails" TEXT,
    "remark" TEXT,
    "status" TEXT NOT NULL,
    "decidedBy" INTEGER NOT NULL,
    "decidedAt" TIMESTAMP(3),
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReviewDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewDecisionHistory" (
    "id" SERIAL NOT NULL,
    "decisionId" INTEGER NOT NULL,
    "taskId" INTEGER NOT NULL,
    "bookId" INTEGER NOT NULL,
    "decisionType" TEXT NOT NULL,
    "scopeType" TEXT NOT NULL,
    "scopeCustomerIds" TEXT,
    "actionDetails" TEXT,
    "remark" TEXT,
    "operation" TEXT NOT NULL,
    "operatedBy" INTEGER NOT NULL,
    "operatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewDecisionHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RiskSignal" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "bundleId" UUID,
    "isbn" TEXT NOT NULL,
    "recordId" INTEGER,
    "dimension" TEXT NOT NULL,
    "evidence" TEXT,
    "source" TEXT NOT NULL,
    "severity" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RiskSignal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SensitiveTerm" (
    "id" SERIAL NOT NULL,
    "term" TEXT NOT NULL,
    "dimension" TEXT NOT NULL,
    "version" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SensitiveTerm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SensitiveLibraryTerm" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "term" TEXT NOT NULL,
    "language" TEXT DEFAULT 'EN',
    "aliasesJson" TEXT,
    "variantsJson" TEXT,
    "synonymsJson" TEXT,
    "dimension" TEXT NOT NULL,
    "reasonCode" TEXT,
    "level" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SensitiveLibraryTerm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SensitiveLibraryCooccurrence" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "anchor" TEXT NOT NULL,
    "companionsJson" TEXT NOT NULL,
    "slop" INTEGER NOT NULL DEFAULT 60,
    "level" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SensitiveLibraryCooccurrence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SensitiveLibraryPending" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "elementType" TEXT NOT NULL,
    "payloadJson" TEXT NOT NULL,
    "bindingJson" TEXT NOT NULL,
    "createdBy" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedBy" INTEGER,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,

    CONSTRAINT "SensitiveLibraryPending_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SensitiveLibraryRelease" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "configVersion" TEXT,
    "termsJson" TEXT,
    "cooccurrencesJson" TEXT,
    "listsJson" TEXT,
    "entitiesJson" TEXT,
    "themesJson" TEXT,
    "publishedAt" TIMESTAMP(3),
    "publishedById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SensitiveLibraryRelease_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformSensitiveLibraryTerm" (
    "id" SERIAL NOT NULL,
    "term" TEXT NOT NULL,
    "language" TEXT DEFAULT 'EN',
    "aliasesJson" TEXT,
    "variantsJson" TEXT,
    "synonymsJson" TEXT,
    "dimension" TEXT NOT NULL,
    "reasonCode" TEXT,
    "level" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformSensitiveLibraryTerm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformSensitiveLibraryCooccurrence" (
    "id" SERIAL NOT NULL,
    "anchor" TEXT NOT NULL,
    "companionsJson" TEXT NOT NULL,
    "slop" INTEGER NOT NULL DEFAULT 60,
    "level" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformSensitiveLibraryCooccurrence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformSensitiveLibraryRelease" (
    "id" SERIAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "configVersion" TEXT,
    "termsJson" TEXT,
    "cooccurrencesJson" TEXT,
    "listsJson" TEXT,
    "entitiesJson" TEXT,
    "themesJson" TEXT,
    "publishedAt" TIMESTAMP(3),
    "publishedById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformSensitiveLibraryRelease_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformSensitiveEntity" (
    "id" SERIAL NOT NULL,
    "type" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "aliasesJson" TEXT,
    "dimension" TEXT NOT NULL,
    "reasonCode" TEXT,
    "level" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformSensitiveEntity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformSensitiveTheme" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "aliasesJson" TEXT,
    "variantsJson" TEXT,
    "synonymsJson" TEXT,
    "description" TEXT,
    "dimension" TEXT NOT NULL,
    "reasonCode" TEXT,
    "level" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformSensitiveTheme_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformSensitiveListGroup" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "listType" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformSensitiveListGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformSensitiveListItem" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "matchType" TEXT NOT NULL DEFAULT 'ISBN',
    "matchValue" TEXT NOT NULL,
    "reason" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformSensitiveListItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SensitiveEntity" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "aliasesJson" TEXT,
    "dimension" TEXT NOT NULL,
    "reasonCode" TEXT,
    "level" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SensitiveEntity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SensitiveTheme" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "aliasesJson" TEXT,
    "variantsJson" TEXT,
    "synonymsJson" TEXT,
    "description" TEXT,
    "dimension" TEXT NOT NULL,
    "reasonCode" TEXT,
    "level" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SensitiveTheme_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SensitiveTag" (
    "id" UUID NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "key" TEXT,
    "name" TEXT NOT NULL,
    "category" TEXT,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ENABLED',
    "createdBy" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SensitiveTag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SensitiveGroup" (
    "id" UUID NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ENABLED',
    "createdBy" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SensitiveGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SensitiveTermTag" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "termId" INTEGER NOT NULL,
    "tagId" UUID NOT NULL,

    CONSTRAINT "SensitiveTermTag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SensitiveTermGroup" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "termId" INTEGER NOT NULL,
    "groupId" UUID NOT NULL,

    CONSTRAINT "SensitiveTermGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SensitiveEntityTag" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "entityId" INTEGER NOT NULL,
    "tagId" UUID NOT NULL,

    CONSTRAINT "SensitiveEntityTag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SensitiveEntityGroup" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "entityId" INTEGER NOT NULL,
    "groupId" UUID NOT NULL,

    CONSTRAINT "SensitiveEntityGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SensitiveThemeTag" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "themeId" INTEGER NOT NULL,
    "tagId" UUID NOT NULL,

    CONSTRAINT "SensitiveThemeTag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SensitiveThemeGroup" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "themeId" INTEGER NOT NULL,
    "groupId" UUID NOT NULL,

    CONSTRAINT "SensitiveThemeGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SensitiveCooccurrenceTag" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "cooccurrenceId" INTEGER NOT NULL,
    "tagId" UUID NOT NULL,

    CONSTRAINT "SensitiveCooccurrenceTag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SensitiveCooccurrenceGroup" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "cooccurrenceId" INTEGER NOT NULL,
    "groupId" UUID NOT NULL,

    CONSTRAINT "SensitiveCooccurrenceGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SensitiveListGroup" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "listType" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SensitiveListGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SensitiveListItem" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "groupId" INTEGER NOT NULL,
    "matchType" TEXT NOT NULL DEFAULT 'ISBN',
    "matchValue" TEXT NOT NULL,
    "reason" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SensitiveListItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewDecisionEvent" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "bookId" INTEGER NOT NULL,
    "taskId" INTEGER,
    "kind" TEXT NOT NULL,
    "listType" TEXT NOT NULL,
    "groupId" INTEGER,
    "groupName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "configVersion" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "detailsJson" TEXT,

    CONSTRAINT "ReviewDecisionEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantTerm" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantTerm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantTermGroup" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantTermGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantTermGroupMember" (
    "groupId" INTEGER NOT NULL,
    "termId" INTEGER NOT NULL,

    CONSTRAINT "TenantTermGroupMember_pkey" PRIMARY KEY ("groupId","termId")
);

-- CreateTable
CREATE TABLE "TenantPattern" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "tag" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "score" INTEGER NOT NULL,
    "configJson" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantPattern_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserSensitiveGroup" (
    "id" SERIAL NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserSensitiveGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserSensitiveAnchor" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "term" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserSensitiveAnchor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserSensitiveContext" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "term" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserSensitiveContext_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserSensitiveRule" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "slop" INTEGER NOT NULL DEFAULT 0,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserSensitiveRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformSensitiveGroup" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformSensitiveGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformSensitiveAnchor" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "term" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlatformSensitiveAnchor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformSensitiveContext" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "term" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlatformSensitiveContext_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformSensitiveRule" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "slop" INTEGER NOT NULL DEFAULT 0,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformSensitiveRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformSensitivePublish" (
    "id" SERIAL NOT NULL,
    "version" TEXT NOT NULL,
    "note" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedAt" TIMESTAMP(3),

    CONSTRAINT "PlatformSensitivePublish_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformSensitiveAssignment" (
    "id" SERIAL NOT NULL,
    "tenantId" TEXT NOT NULL,
    "publishId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlatformSensitiveAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MachineReviewJob" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "bundleId" UUID,
    "taskId" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "triggeredBy" TEXT NOT NULL,
    "ruleVersion" TEXT,
    "effectiveAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rulesetHash" VARCHAR(64),
    "model" TEXT,
    "idempotencyKey" TEXT,
    "summary" TEXT,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MachineReviewJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MachineReviewFinding" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "bundleId" UUID,
    "jobId" INTEGER NOT NULL,
    "taskId" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "field" TEXT,
    "dimension" TEXT NOT NULL,
    "term" TEXT NOT NULL,
    "variant" TEXT,
    "context" TEXT,
    "chapter" TEXT,
    "page" TEXT,
    "paragraph" TEXT,
    "offsetStart" INTEGER,
    "offsetEnd" INTEGER,
    "normalizationJson" JSONB,
    "ruleId" VARCHAR(128),
    "ruleType" VARCHAR(32),
    "rulesetHash" VARCHAR(64),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MachineReviewFinding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MachineReviewFeedback" (
    "id" SERIAL NOT NULL,
    "findingId" INTEGER NOT NULL,
    "reviewer" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MachineReviewFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MachineReviewRuleDraft" (
    "tenantId" INTEGER NOT NULL,
    "id" TEXT NOT NULL,
    "ruleType" TEXT NOT NULL,
    "ruleTrack" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "payloadJson" JSONB,
    "createdBy" INTEGER,
    "updatedBy" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastPublishedAt" TIMESTAMP(3),
    "publishedRulesetHash" VARCHAR(64),

    CONSTRAINT "MachineReviewRuleDraft_pkey" PRIMARY KEY ("tenantId","id")
);

-- CreateTable
CREATE TABLE "RuleSelectorMigrationLog" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "ruleId" TEXT NOT NULL,
    "migrationLabel" TEXT NOT NULL,
    "dryRun" BOOLEAN NOT NULL DEFAULT true,
    "changesJson" JSONB,
    "problemsJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RuleSelectorMigrationLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MachineReviewDataQuarantine" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER,
    "recordType" TEXT NOT NULL,
    "recordId" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "payloadJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MachineReviewDataQuarantine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RuleBundle" (
    "id" UUID NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,
    "fingerprint" VARCHAR(64) NOT NULL,
    "payloadJson" JSONB NOT NULL,
    "createdBy" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedAt" TIMESTAMP(3),

    CONSTRAINT "RuleBundle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MachineReviewConfig" (
    "id" SERIAL NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "autoRun" BOOLEAN NOT NULL DEFAULT true,
    "quota" INTEGER NOT NULL DEFAULT 0,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "textStandardizeEnableNFKC" BOOLEAN NOT NULL DEFAULT false,
    "textStandardizeEnableHansConversion" BOOLEAN NOT NULL DEFAULT false,
    "textStandardizeEnablePunctGapFold" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MachineReviewConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UploadSession" (
    "id" TEXT NOT NULL,
    "expireAt" TIMESTAMP(3) NOT NULL,
    "boundTaskId" INTEGER NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UploadSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewAttachment" (
    "id" SERIAL NOT NULL,
    "recordId" INTEGER,
    "uploadSessionId" TEXT,
    "cosKey" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "mime" TEXT,
    "size" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookAsset" (
    "id" TEXT NOT NULL,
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
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "replacedById" TEXT,

    CONSTRAINT "BookAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssetAnnotation" (
    "id" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "label" TEXT,
    "bbox" TEXT NOT NULL,
    "note" TEXT,
    "createdBy" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssetAnnotation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssetRecognitionJob" (
    "id" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "provider" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "errorMessage" TEXT,
    "resultJson" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssetRecognitionJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RiskFact" (
    "id" TEXT NOT NULL,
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
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RiskFact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DictItem" (
    "id" SERIAL NOT NULL,
    "dictType" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "sort" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "DictItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiConfig" (
    "id" SERIAL NOT NULL,
    "apiUrl" TEXT NOT NULL,
    "apiKey" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "prompt" TEXT,
    "temperature" DOUBLE PRECISION NOT NULL DEFAULT 0.2,
    "maxTokens" INTEGER NOT NULL DEFAULT 512,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" SERIAL NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "before" TEXT,
    "after" TEXT,
    "reason" TEXT,
    "operator" TEXT NOT NULL,
    "ip" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tenant" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shortName" TEXT,
    "address" TEXT,
    "phone" TEXT,
    "contactName" TEXT,
    "contactEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Tenant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantEntitlement" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "feature" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "quota" INTEGER NOT NULL DEFAULT 0,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantEntitlement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" SERIAL NOT NULL,
    "username" TEXT NOT NULL,
    "displayName" TEXT,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'REVIEWER',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "tenantId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformBookField" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "dataType" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlatformBookField_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformBook" (
    "id" SERIAL NOT NULL,
    "isbn" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformBook_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformBookPending" (
    "id" SERIAL NOT NULL,
    "isbn" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformBookPending_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformDataUsage" (
    "id" SERIAL NOT NULL,
    "taskId" INTEGER,
    "isbn" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "billable" BOOLEAN NOT NULL DEFAULT true,
    "operator" TEXT NOT NULL,
    "fieldsUsed" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlatformDataUsage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UsageLog" (
    "id" SERIAL NOT NULL,
    "tenantId" TEXT,
    "userId" INTEGER,
    "serviceName" TEXT NOT NULL,
    "units" INTEGER NOT NULL DEFAULT 1,
    "mode" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UsageLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Customer_code_key" ON "Customer"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Book_isbn_key" ON "Book"("isbn");

-- CreateIndex
CREATE INDEX "ReviewDecision_taskId_idx" ON "ReviewDecision"("taskId");

-- CreateIndex
CREATE INDEX "ReviewDecision_bookId_idx" ON "ReviewDecision"("bookId");

-- CreateIndex
CREATE INDEX "ReviewDecision_status_idx" ON "ReviewDecision"("status");

-- CreateIndex
CREATE INDEX "ReviewDecisionHistory_decisionId_idx" ON "ReviewDecisionHistory"("decisionId");

-- CreateIndex
CREATE INDEX "ReviewDecisionHistory_taskId_idx" ON "ReviewDecisionHistory"("taskId");

-- CreateIndex
CREATE INDEX "ReviewDecisionHistory_bookId_idx" ON "ReviewDecisionHistory"("bookId");

-- CreateIndex
CREATE INDEX "RiskSignal_isbn_createdAt_idx" ON "RiskSignal"("isbn", "createdAt");

-- CreateIndex
CREATE INDEX "RiskSignal_tenantId_createdAt_idx" ON "RiskSignal"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "RiskSignal_bundleId_idx" ON "RiskSignal"("bundleId");

-- CreateIndex
CREATE INDEX "SensitiveTerm_dimension_idx" ON "SensitiveTerm"("dimension");

-- CreateIndex
CREATE INDEX "SensitiveTerm_term_idx" ON "SensitiveTerm"("term");

-- CreateIndex
CREATE INDEX "SensitiveLibraryTerm_term_idx" ON "SensitiveLibraryTerm"("term");

-- CreateIndex
CREATE INDEX "SensitiveLibraryTerm_dimension_idx" ON "SensitiveLibraryTerm"("dimension");

-- CreateIndex
CREATE INDEX "SensitiveLibraryTerm_tenantId_enabled_idx" ON "SensitiveLibraryTerm"("tenantId", "enabled");

-- CreateIndex
CREATE INDEX "SensitiveLibraryCooccurrence_anchor_idx" ON "SensitiveLibraryCooccurrence"("anchor");

-- CreateIndex
CREATE INDEX "SensitiveLibraryCooccurrence_tenantId_enabled_idx" ON "SensitiveLibraryCooccurrence"("tenantId", "enabled");

-- CreateIndex
CREATE INDEX "SensitiveLibraryPending_tenantId_status_idx" ON "SensitiveLibraryPending"("tenantId", "status");

-- CreateIndex
CREATE INDEX "SensitiveLibraryPending_tenantId_elementType_idx" ON "SensitiveLibraryPending"("tenantId", "elementType");

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveLibraryRelease_configVersion_key" ON "SensitiveLibraryRelease"("configVersion");

-- CreateIndex
CREATE INDEX "SensitiveLibraryRelease_status_publishedAt_idx" ON "SensitiveLibraryRelease"("status", "publishedAt");

-- CreateIndex
CREATE INDEX "SensitiveLibraryRelease_isActive_publishedAt_idx" ON "SensitiveLibraryRelease"("isActive", "publishedAt");

-- CreateIndex
CREATE INDEX "SensitiveLibraryRelease_tenantId_status_publishedAt_idx" ON "SensitiveLibraryRelease"("tenantId", "status", "publishedAt");

-- CreateIndex
CREATE INDEX "PlatformSensitiveLibraryTerm_term_idx" ON "PlatformSensitiveLibraryTerm"("term");

-- CreateIndex
CREATE INDEX "PlatformSensitiveLibraryTerm_dimension_idx" ON "PlatformSensitiveLibraryTerm"("dimension");

-- CreateIndex
CREATE INDEX "PlatformSensitiveLibraryTerm_enabled_idx" ON "PlatformSensitiveLibraryTerm"("enabled");

-- CreateIndex
CREATE INDEX "PlatformSensitiveLibraryCooccurrence_anchor_idx" ON "PlatformSensitiveLibraryCooccurrence"("anchor");

-- CreateIndex
CREATE INDEX "PlatformSensitiveLibraryCooccurrence_enabled_idx" ON "PlatformSensitiveLibraryCooccurrence"("enabled");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSensitiveLibraryRelease_configVersion_key" ON "PlatformSensitiveLibraryRelease"("configVersion");

-- CreateIndex
CREATE INDEX "PlatformSensitiveLibraryRelease_status_publishedAt_idx" ON "PlatformSensitiveLibraryRelease"("status", "publishedAt");

-- CreateIndex
CREATE INDEX "PlatformSensitiveLibraryRelease_isActive_publishedAt_idx" ON "PlatformSensitiveLibraryRelease"("isActive", "publishedAt");

-- CreateIndex
CREATE INDEX "PlatformSensitiveEntity_type_enabled_idx" ON "PlatformSensitiveEntity"("type", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSensitiveEntity_type_name_key" ON "PlatformSensitiveEntity"("type", "name");

-- CreateIndex
CREATE INDEX "PlatformSensitiveTheme_enabled_idx" ON "PlatformSensitiveTheme"("enabled");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSensitiveTheme_code_key" ON "PlatformSensitiveTheme"("code");

-- CreateIndex
CREATE INDEX "PlatformSensitiveListGroup_listType_enabled_idx" ON "PlatformSensitiveListGroup"("listType", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSensitiveListGroup_listType_name_key" ON "PlatformSensitiveListGroup"("listType", "name");

-- CreateIndex
CREATE INDEX "PlatformSensitiveListItem_matchType_matchValue_enabled_idx" ON "PlatformSensitiveListItem"("matchType", "matchValue", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSensitiveListItem_groupId_matchType_matchValue_key" ON "PlatformSensitiveListItem"("groupId", "matchType", "matchValue");

-- CreateIndex
CREATE INDEX "SensitiveEntity_tenantId_type_enabled_idx" ON "SensitiveEntity"("tenantId", "type", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveEntity_tenantId_type_name_key" ON "SensitiveEntity"("tenantId", "type", "name");

-- CreateIndex
CREATE INDEX "SensitiveTheme_tenantId_enabled_idx" ON "SensitiveTheme"("tenantId", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveTheme_tenantId_code_key" ON "SensitiveTheme"("tenantId", "code");

-- CreateIndex
CREATE INDEX "SensitiveTag_tenantId_status_createdAt_idx" ON "SensitiveTag"("tenantId", "status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveTag_tenantId_name_key" ON "SensitiveTag"("tenantId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveTag_tenantId_key_key" ON "SensitiveTag"("tenantId", "key");

-- CreateIndex
CREATE INDEX "SensitiveGroup_tenantId_status_createdAt_idx" ON "SensitiveGroup"("tenantId", "status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveGroup_tenantId_name_key" ON "SensitiveGroup"("tenantId", "name");

-- CreateIndex
CREATE INDEX "SensitiveTermTag_tenantId_tagId_idx" ON "SensitiveTermTag"("tenantId", "tagId");

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveTermTag_tenantId_termId_tagId_key" ON "SensitiveTermTag"("tenantId", "termId", "tagId");

-- CreateIndex
CREATE INDEX "SensitiveTermGroup_tenantId_groupId_idx" ON "SensitiveTermGroup"("tenantId", "groupId");

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveTermGroup_tenantId_termId_groupId_key" ON "SensitiveTermGroup"("tenantId", "termId", "groupId");

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveEntityTag_tenantId_entityId_tagId_key" ON "SensitiveEntityTag"("tenantId", "entityId", "tagId");

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveEntityGroup_tenantId_entityId_groupId_key" ON "SensitiveEntityGroup"("tenantId", "entityId", "groupId");

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveThemeTag_tenantId_themeId_tagId_key" ON "SensitiveThemeTag"("tenantId", "themeId", "tagId");

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveThemeGroup_tenantId_themeId_groupId_key" ON "SensitiveThemeGroup"("tenantId", "themeId", "groupId");

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveCooccurrenceTag_tenantId_cooccurrenceId_tagId_key" ON "SensitiveCooccurrenceTag"("tenantId", "cooccurrenceId", "tagId");

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveCooccurrenceGroup_tenantId_cooccurrenceId_groupId_key" ON "SensitiveCooccurrenceGroup"("tenantId", "cooccurrenceId", "groupId");

-- CreateIndex
CREATE INDEX "SensitiveListGroup_tenantId_listType_enabled_idx" ON "SensitiveListGroup"("tenantId", "listType", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveListGroup_tenantId_listType_name_key" ON "SensitiveListGroup"("tenantId", "listType", "name");

-- CreateIndex
CREATE INDEX "SensitiveListItem_tenantId_matchType_matchValue_enabled_idx" ON "SensitiveListItem"("tenantId", "matchType", "matchValue", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveListItem_tenantId_groupId_matchType_matchValue_key" ON "SensitiveListItem"("tenantId", "groupId", "matchType", "matchValue");

-- CreateIndex
CREATE INDEX "ReviewDecisionEvent_tenantId_bookId_kind_occurredAt_idx" ON "ReviewDecisionEvent"("tenantId", "bookId", "kind", "occurredAt");

-- CreateIndex
CREATE INDEX "ReviewDecisionEvent_tenantId_taskId_kind_occurredAt_idx" ON "ReviewDecisionEvent"("tenantId", "taskId", "kind", "occurredAt");

-- CreateIndex
CREATE INDEX "TenantTerm_tenantId_idx" ON "TenantTerm"("tenantId");

-- CreateIndex
CREATE INDEX "TenantTerm_text_idx" ON "TenantTerm"("text");

-- CreateIndex
CREATE INDEX "TenantTermGroup_tenantId_idx" ON "TenantTermGroup"("tenantId");

-- CreateIndex
CREATE INDEX "TenantTermGroupMember_termId_idx" ON "TenantTermGroupMember"("termId");

-- CreateIndex
CREATE INDEX "TenantPattern_tenantId_idx" ON "TenantPattern"("tenantId");

-- CreateIndex
CREATE INDEX "UserSensitiveGroup_tenantId_idx" ON "UserSensitiveGroup"("tenantId");

-- CreateIndex
CREATE INDEX "UserSensitiveAnchor_groupId_idx" ON "UserSensitiveAnchor"("groupId");

-- CreateIndex
CREATE INDEX "UserSensitiveContext_groupId_idx" ON "UserSensitiveContext"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "UserSensitiveRule_groupId_key" ON "UserSensitiveRule"("groupId");

-- CreateIndex
CREATE INDEX "PlatformSensitiveAnchor_groupId_idx" ON "PlatformSensitiveAnchor"("groupId");

-- CreateIndex
CREATE INDEX "PlatformSensitiveContext_groupId_idx" ON "PlatformSensitiveContext"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSensitiveRule_groupId_key" ON "PlatformSensitiveRule"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSensitivePublish_version_key" ON "PlatformSensitivePublish"("version");

-- CreateIndex
CREATE INDEX "PlatformSensitiveAssignment_tenantId_idx" ON "PlatformSensitiveAssignment"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSensitiveAssignment_tenantId_key" ON "PlatformSensitiveAssignment"("tenantId");

-- CreateIndex
CREATE INDEX "MachineReviewJob_taskId_createdAt_idx" ON "MachineReviewJob"("taskId", "createdAt");

-- CreateIndex
CREATE INDEX "MachineReviewJob_tenantId_createdAt_idx" ON "MachineReviewJob"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "MachineReviewJob_bundleId_idx" ON "MachineReviewJob"("bundleId");

-- CreateIndex
CREATE INDEX "MachineReviewJob_rulesetHash_idx" ON "MachineReviewJob"("rulesetHash");

-- CreateIndex
CREATE UNIQUE INDEX "MachineReviewJob_idempotencyKey_key" ON "MachineReviewJob"("idempotencyKey");

-- CreateIndex
CREATE INDEX "MachineReviewFinding_taskId_createdAt_idx" ON "MachineReviewFinding"("taskId", "createdAt");

-- CreateIndex
CREATE INDEX "MachineReviewFinding_tenantId_taskId_createdAt_idx" ON "MachineReviewFinding"("tenantId", "taskId", "createdAt");

-- CreateIndex
CREATE INDEX "MachineReviewFinding_bundleId_idx" ON "MachineReviewFinding"("bundleId");

-- CreateIndex
CREATE INDEX "MachineReviewFinding_rulesetHash_idx" ON "MachineReviewFinding"("rulesetHash");

-- CreateIndex
CREATE INDEX "MachineReviewFinding_jobId_rulesetHash_idx" ON "MachineReviewFinding"("jobId", "rulesetHash");

-- CreateIndex
CREATE INDEX "MachineReviewRuleDraft_tenantId_status_idx" ON "MachineReviewRuleDraft"("tenantId", "status");

-- CreateIndex
CREATE INDEX "MachineReviewRuleDraft_tenantId_ruleType_idx" ON "MachineReviewRuleDraft"("tenantId", "ruleType");

-- CreateIndex
CREATE INDEX "RuleSelectorMigrationLog_tenantId_createdAt_idx" ON "RuleSelectorMigrationLog"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "RuleSelectorMigrationLog_ruleId_createdAt_idx" ON "RuleSelectorMigrationLog"("ruleId", "createdAt");

-- CreateIndex
CREATE INDEX "MachineReviewDataQuarantine_recordType_recordId_idx" ON "MachineReviewDataQuarantine"("recordType", "recordId");

-- CreateIndex
CREATE INDEX "MachineReviewDataQuarantine_tenantId_createdAt_idx" ON "MachineReviewDataQuarantine"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "RuleBundle_tenantId_isActive_createdAt_idx" ON "RuleBundle"("tenantId", "isActive", "createdAt");

-- CreateIndex
CREATE INDEX "RuleBundle_tenantId_createdAt_idx" ON "RuleBundle"("tenantId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "RuleBundle_tenantId_version_key" ON "RuleBundle"("tenantId", "version");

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

-- CreateIndex
CREATE UNIQUE INDEX "DictItem_dictType_code_key" ON "DictItem"("dictType", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Tenant_code_key" ON "Tenant"("code");

-- CreateIndex
CREATE INDEX "TenantEntitlement_tenantId_feature_idx" ON "TenantEntitlement"("tenantId", "feature");

-- CreateIndex
CREATE UNIQUE INDEX "TenantEntitlement_tenantId_feature_key" ON "TenantEntitlement"("tenantId", "feature");

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformBookField_key_key" ON "PlatformBookField"("key");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformBook_isbn_key" ON "PlatformBook"("isbn");

-- CreateIndex
CREATE INDEX "PlatformBookPending_isbn_status_idx" ON "PlatformBookPending"("isbn", "status");

-- CreateIndex
CREATE INDEX "UsageLog_serviceName_createdAt_idx" ON "UsageLog"("serviceName", "createdAt");

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewRecord" ADD CONSTRAINT "ReviewRecord_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "ReviewTask"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiskSignal" ADD CONSTRAINT "RiskSignal_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "ReviewRecord"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SensitiveLibraryRelease" ADD CONSTRAINT "SensitiveLibraryRelease_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformSensitiveLibraryRelease" ADD CONSTRAINT "PlatformSensitiveLibraryRelease_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformSensitiveListItem" ADD CONSTRAINT "PlatformSensitiveListItem_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "PlatformSensitiveListGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SensitiveListItem" ADD CONSTRAINT "SensitiveListItem_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "SensitiveListGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantTerm" ADD CONSTRAINT "TenantTerm_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantTermGroup" ADD CONSTRAINT "TenantTermGroup_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantTermGroupMember" ADD CONSTRAINT "TenantTermGroupMember_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "TenantTermGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantTermGroupMember" ADD CONSTRAINT "TenantTermGroupMember_termId_fkey" FOREIGN KEY ("termId") REFERENCES "TenantTerm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantPattern" ADD CONSTRAINT "TenantPattern_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserSensitiveAnchor" ADD CONSTRAINT "UserSensitiveAnchor_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "UserSensitiveGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserSensitiveContext" ADD CONSTRAINT "UserSensitiveContext_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "UserSensitiveGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserSensitiveRule" ADD CONSTRAINT "UserSensitiveRule_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "UserSensitiveGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformSensitiveAnchor" ADD CONSTRAINT "PlatformSensitiveAnchor_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "PlatformSensitiveGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformSensitiveContext" ADD CONSTRAINT "PlatformSensitiveContext_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "PlatformSensitiveGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformSensitiveRule" ADD CONSTRAINT "PlatformSensitiveRule_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "PlatformSensitiveGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformSensitiveAssignment" ADD CONSTRAINT "PlatformSensitiveAssignment_publishId_fkey" FOREIGN KEY ("publishId") REFERENCES "PlatformSensitivePublish"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MachineReviewJob" ADD CONSTRAINT "MachineReviewJob_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "ReviewTask"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MachineReviewFinding" ADD CONSTRAINT "MachineReviewFinding_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "MachineReviewJob"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MachineReviewFinding" ADD CONSTRAINT "MachineReviewFinding_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "ReviewTask"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MachineReviewFeedback" ADD CONSTRAINT "MachineReviewFeedback_findingId_fkey" FOREIGN KEY ("findingId") REFERENCES "MachineReviewFinding"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewAttachment" ADD CONSTRAINT "ReviewAttachment_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "ReviewRecord"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewAttachment" ADD CONSTRAINT "ReviewAttachment_uploadSessionId_fkey" FOREIGN KEY ("uploadSessionId") REFERENCES "UploadSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookAsset" ADD CONSTRAINT "BookAsset_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "ReviewTask"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetAnnotation" ADD CONSTRAINT "AssetAnnotation_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "BookAsset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetRecognitionJob" ADD CONSTRAINT "AssetRecognitionJob_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "BookAsset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiskFact" ADD CONSTRAINT "RiskFact_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "ReviewTask"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantEntitlement" ADD CONSTRAINT "TenantEntitlement_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
