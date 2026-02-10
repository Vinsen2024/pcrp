-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "public"."AiConfig" (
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
CREATE TABLE "public"."AssetAnnotation" (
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
CREATE TABLE "public"."AssetRecognitionJob" (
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
CREATE TABLE "public"."AuditLog" (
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
CREATE TABLE "public"."Book" (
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
CREATE TABLE "public"."BookAsset" (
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
CREATE TABLE "public"."Customer" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."DictItem" (
    "id" SERIAL NOT NULL,
    "dictType" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "sort" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "DictItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."MachineReviewConfig" (
    "id" SERIAL NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "autoRun" BOOLEAN NOT NULL DEFAULT true,
    "quota" INTEGER NOT NULL DEFAULT 0,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MachineReviewConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."MachineReviewFeedback" (
    "id" SERIAL NOT NULL,
    "findingId" INTEGER NOT NULL,
    "reviewer" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MachineReviewFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."MachineReviewFinding" (
    "id" SERIAL NOT NULL,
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
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MachineReviewFinding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."MachineReviewJob" (
    "id" SERIAL NOT NULL,
    "taskId" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "triggeredBy" TEXT NOT NULL,
    "ruleVersion" TEXT,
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
CREATE TABLE "public"."Order" (
    "id" SERIAL NOT NULL,
    "source" TEXT NOT NULL,
    "orderNo" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."OrderItem" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "isbn" TEXT NOT NULL,
    "qty" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PlatformBook" (
    "id" SERIAL NOT NULL,
    "isbn" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformBook_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PlatformBookField" (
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
CREATE TABLE "public"."PlatformBookPending" (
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
CREATE TABLE "public"."PlatformDataUsage" (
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
CREATE TABLE "public"."PlatformSensitiveAnchor" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "term" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlatformSensitiveAnchor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PlatformSensitiveAssignment" (
    "id" SERIAL NOT NULL,
    "tenantId" TEXT NOT NULL,
    "publishId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlatformSensitiveAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PlatformSensitiveContext" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "term" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlatformSensitiveContext_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PlatformSensitiveEntity" (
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
CREATE TABLE "public"."PlatformSensitiveGroup" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformSensitiveGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PlatformSensitiveLibraryCooccurrence" (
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
CREATE TABLE "public"."PlatformSensitiveLibraryRelease" (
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
CREATE TABLE "public"."PlatformSensitiveLibraryTerm" (
    "id" SERIAL NOT NULL,
    "term" TEXT NOT NULL,
    "language" TEXT DEFAULT 'EN',
    "dimension" TEXT NOT NULL,
    "reasonCode" TEXT,
    "level" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformSensitiveLibraryTerm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PlatformSensitiveListGroup" (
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
CREATE TABLE "public"."PlatformSensitiveListItem" (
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
CREATE TABLE "public"."PlatformSensitivePublish" (
    "id" SERIAL NOT NULL,
    "version" TEXT NOT NULL,
    "note" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedAt" TIMESTAMP(3),

    CONSTRAINT "PlatformSensitivePublish_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PlatformSensitiveRule" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "slop" INTEGER NOT NULL DEFAULT 0,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformSensitiveRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PlatformSensitiveTheme" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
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
CREATE TABLE "public"."ReviewAttachment" (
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
CREATE TABLE "public"."ReviewDecision" (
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
CREATE TABLE "public"."ReviewDecisionEvent" (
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
CREATE TABLE "public"."ReviewDecisionHistory" (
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
CREATE TABLE "public"."ReviewRecord" (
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
CREATE TABLE "public"."ReviewTask" (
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
CREATE TABLE "public"."RiskFact" (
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
CREATE TABLE "public"."RiskSignal" (
    "id" SERIAL NOT NULL,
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
CREATE TABLE "public"."SensitiveEntity" (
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
CREATE TABLE "public"."SensitiveLibraryCooccurrence" (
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
CREATE TABLE "public"."SensitiveLibraryPending" (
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
CREATE TABLE "public"."SensitiveLibraryRelease" (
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
CREATE TABLE "public"."SensitiveLibraryTerm" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "term" TEXT NOT NULL,
    "language" TEXT DEFAULT 'EN',
    "dimension" TEXT NOT NULL,
    "reasonCode" TEXT,
    "level" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SensitiveLibraryTerm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SensitiveListGroup" (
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
CREATE TABLE "public"."SensitiveListItem" (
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
CREATE TABLE "public"."SensitiveTerm" (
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
CREATE TABLE "public"."SensitiveTheme" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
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
CREATE TABLE "public"."Tenant" (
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
CREATE TABLE "public"."TenantEntitlement" (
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
CREATE TABLE "public"."TenantPattern" (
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
CREATE TABLE "public"."TenantTerm" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantTerm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TenantTermGroup" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantTermGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TenantTermGroupMember" (
    "groupId" INTEGER NOT NULL,
    "termId" INTEGER NOT NULL,

    CONSTRAINT "TenantTermGroupMember_pkey" PRIMARY KEY ("groupId","termId")
);

-- CreateTable
CREATE TABLE "public"."UploadSession" (
    "id" TEXT NOT NULL,
    "expireAt" TIMESTAMP(3) NOT NULL,
    "boundTaskId" INTEGER NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UploadSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."UsageLog" (
    "id" SERIAL NOT NULL,
    "tenantId" TEXT,
    "userId" INTEGER,
    "serviceName" TEXT NOT NULL,
    "units" INTEGER NOT NULL DEFAULT 1,
    "mode" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UsageLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."User" (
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
CREATE TABLE "public"."UserSensitiveAnchor" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "term" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserSensitiveAnchor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."UserSensitiveContext" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "term" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserSensitiveContext_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."UserSensitiveGroup" (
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
CREATE TABLE "public"."UserSensitiveRule" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "slop" INTEGER NOT NULL DEFAULT 0,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserSensitiveRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AssetAnnotation_assetId_idx" ON "public"."AssetAnnotation"("assetId" ASC);

-- CreateIndex
CREATE INDEX "AssetRecognitionJob_assetId_provider_status_idx" ON "public"."AssetRecognitionJob"("assetId" ASC, "provider" ASC, "status" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "Book_isbn_key" ON "public"."Book"("isbn" ASC);

-- CreateIndex
CREATE INDEX "BookAsset_role_type_idx" ON "public"."BookAsset"("role" ASC, "type" ASC);

-- CreateIndex
CREATE INDEX "BookAsset_taskId_idx" ON "public"."BookAsset"("taskId" ASC);

-- CreateIndex
CREATE INDEX "BookAsset_tenantId_bookId_idx" ON "public"."BookAsset"("tenantId" ASC, "bookId" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "Customer_code_key" ON "public"."Customer"("code" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "DictItem_dictType_code_key" ON "public"."DictItem"("dictType" ASC, "code" ASC);

-- CreateIndex
CREATE INDEX "MachineReviewFinding_taskId_createdAt_idx" ON "public"."MachineReviewFinding"("taskId" ASC, "createdAt" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "MachineReviewJob_idempotencyKey_key" ON "public"."MachineReviewJob"("idempotencyKey" ASC);

-- CreateIndex
CREATE INDEX "MachineReviewJob_taskId_createdAt_idx" ON "public"."MachineReviewJob"("taskId" ASC, "createdAt" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "PlatformBook_isbn_key" ON "public"."PlatformBook"("isbn" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "PlatformBookField_key_key" ON "public"."PlatformBookField"("key" ASC);

-- CreateIndex
CREATE INDEX "PlatformBookPending_isbn_status_idx" ON "public"."PlatformBookPending"("isbn" ASC, "status" ASC);

-- CreateIndex
CREATE INDEX "PlatformSensitiveAnchor_groupId_idx" ON "public"."PlatformSensitiveAnchor"("groupId" ASC);

-- CreateIndex
CREATE INDEX "PlatformSensitiveAssignment_tenantId_idx" ON "public"."PlatformSensitiveAssignment"("tenantId" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSensitiveAssignment_tenantId_key" ON "public"."PlatformSensitiveAssignment"("tenantId" ASC);

-- CreateIndex
CREATE INDEX "PlatformSensitiveContext_groupId_idx" ON "public"."PlatformSensitiveContext"("groupId" ASC);

-- CreateIndex
CREATE INDEX "PlatformSensitiveEntity_type_enabled_idx" ON "public"."PlatformSensitiveEntity"("type" ASC, "enabled" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSensitiveEntity_type_name_key" ON "public"."PlatformSensitiveEntity"("type" ASC, "name" ASC);

-- CreateIndex
CREATE INDEX "PlatformSensitiveLibraryCooccurrence_anchor_idx" ON "public"."PlatformSensitiveLibraryCooccurrence"("anchor" ASC);

-- CreateIndex
CREATE INDEX "PlatformSensitiveLibraryCooccurrence_enabled_idx" ON "public"."PlatformSensitiveLibraryCooccurrence"("enabled" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSensitiveLibraryRelease_configVersion_key" ON "public"."PlatformSensitiveLibraryRelease"("configVersion" ASC);

-- CreateIndex
CREATE INDEX "PlatformSensitiveLibraryRelease_isActive_publishedAt_idx" ON "public"."PlatformSensitiveLibraryRelease"("isActive" ASC, "publishedAt" ASC);

-- CreateIndex
CREATE INDEX "PlatformSensitiveLibraryRelease_status_publishedAt_idx" ON "public"."PlatformSensitiveLibraryRelease"("status" ASC, "publishedAt" ASC);

-- CreateIndex
CREATE INDEX "PlatformSensitiveLibraryTerm_dimension_idx" ON "public"."PlatformSensitiveLibraryTerm"("dimension" ASC);

-- CreateIndex
CREATE INDEX "PlatformSensitiveLibraryTerm_enabled_idx" ON "public"."PlatformSensitiveLibraryTerm"("enabled" ASC);

-- CreateIndex
CREATE INDEX "PlatformSensitiveLibraryTerm_term_idx" ON "public"."PlatformSensitiveLibraryTerm"("term" ASC);

-- CreateIndex
CREATE INDEX "PlatformSensitiveListGroup_listType_enabled_idx" ON "public"."PlatformSensitiveListGroup"("listType" ASC, "enabled" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSensitiveListGroup_listType_name_key" ON "public"."PlatformSensitiveListGroup"("listType" ASC, "name" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSensitiveListItem_groupId_matchType_matchValue_key" ON "public"."PlatformSensitiveListItem"("groupId" ASC, "matchType" ASC, "matchValue" ASC);

-- CreateIndex
CREATE INDEX "PlatformSensitiveListItem_matchType_matchValue_enabled_idx" ON "public"."PlatformSensitiveListItem"("matchType" ASC, "matchValue" ASC, "enabled" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSensitivePublish_version_key" ON "public"."PlatformSensitivePublish"("version" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSensitiveRule_groupId_key" ON "public"."PlatformSensitiveRule"("groupId" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSensitiveTheme_code_key" ON "public"."PlatformSensitiveTheme"("code" ASC);

-- CreateIndex
CREATE INDEX "PlatformSensitiveTheme_enabled_idx" ON "public"."PlatformSensitiveTheme"("enabled" ASC);

-- CreateIndex
CREATE INDEX "ReviewDecision_bookId_idx" ON "public"."ReviewDecision"("bookId" ASC);

-- CreateIndex
CREATE INDEX "ReviewDecision_status_idx" ON "public"."ReviewDecision"("status" ASC);

-- CreateIndex
CREATE INDEX "ReviewDecision_taskId_idx" ON "public"."ReviewDecision"("taskId" ASC);

-- CreateIndex
CREATE INDEX "ReviewDecisionEvent_tenantId_bookId_kind_occurredAt_idx" ON "public"."ReviewDecisionEvent"("tenantId" ASC, "bookId" ASC, "kind" ASC, "occurredAt" ASC);

-- CreateIndex
CREATE INDEX "ReviewDecisionEvent_tenantId_taskId_kind_occurredAt_idx" ON "public"."ReviewDecisionEvent"("tenantId" ASC, "taskId" ASC, "kind" ASC, "occurredAt" ASC);

-- CreateIndex
CREATE INDEX "ReviewDecisionHistory_bookId_idx" ON "public"."ReviewDecisionHistory"("bookId" ASC);

-- CreateIndex
CREATE INDEX "ReviewDecisionHistory_decisionId_idx" ON "public"."ReviewDecisionHistory"("decisionId" ASC);

-- CreateIndex
CREATE INDEX "ReviewDecisionHistory_taskId_idx" ON "public"."ReviewDecisionHistory"("taskId" ASC);

-- CreateIndex
CREATE INDEX "RiskFact_bookId_idx" ON "public"."RiskFact"("bookId" ASC);

-- CreateIndex
CREATE INDEX "RiskFact_taskId_idx" ON "public"."RiskFact"("taskId" ASC);

-- CreateIndex
CREATE INDEX "RiskSignal_isbn_createdAt_idx" ON "public"."RiskSignal"("isbn" ASC, "createdAt" ASC);

-- CreateIndex
CREATE INDEX "SensitiveEntity_tenantId_type_enabled_idx" ON "public"."SensitiveEntity"("tenantId" ASC, "type" ASC, "enabled" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveEntity_tenantId_type_name_key" ON "public"."SensitiveEntity"("tenantId" ASC, "type" ASC, "name" ASC);

-- CreateIndex
CREATE INDEX "SensitiveLibraryCooccurrence_anchor_idx" ON "public"."SensitiveLibraryCooccurrence"("anchor" ASC);

-- CreateIndex
CREATE INDEX "SensitiveLibraryCooccurrence_tenantId_enabled_idx" ON "public"."SensitiveLibraryCooccurrence"("tenantId" ASC, "enabled" ASC);

-- CreateIndex
CREATE INDEX "SensitiveLibraryPending_tenantId_elementType_idx" ON "public"."SensitiveLibraryPending"("tenantId" ASC, "elementType" ASC);

-- CreateIndex
CREATE INDEX "SensitiveLibraryPending_tenantId_status_idx" ON "public"."SensitiveLibraryPending"("tenantId" ASC, "status" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveLibraryRelease_configVersion_key" ON "public"."SensitiveLibraryRelease"("configVersion" ASC);

-- CreateIndex
CREATE INDEX "SensitiveLibraryRelease_isActive_publishedAt_idx" ON "public"."SensitiveLibraryRelease"("isActive" ASC, "publishedAt" ASC);

-- CreateIndex
CREATE INDEX "SensitiveLibraryRelease_status_publishedAt_idx" ON "public"."SensitiveLibraryRelease"("status" ASC, "publishedAt" ASC);

-- CreateIndex
CREATE INDEX "SensitiveLibraryRelease_tenantId_status_publishedAt_idx" ON "public"."SensitiveLibraryRelease"("tenantId" ASC, "status" ASC, "publishedAt" ASC);

-- CreateIndex
CREATE INDEX "SensitiveLibraryTerm_dimension_idx" ON "public"."SensitiveLibraryTerm"("dimension" ASC);

-- CreateIndex
CREATE INDEX "SensitiveLibraryTerm_tenantId_enabled_idx" ON "public"."SensitiveLibraryTerm"("tenantId" ASC, "enabled" ASC);

-- CreateIndex
CREATE INDEX "SensitiveLibraryTerm_term_idx" ON "public"."SensitiveLibraryTerm"("term" ASC);

-- CreateIndex
CREATE INDEX "SensitiveListGroup_tenantId_listType_enabled_idx" ON "public"."SensitiveListGroup"("tenantId" ASC, "listType" ASC, "enabled" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveListGroup_tenantId_listType_name_key" ON "public"."SensitiveListGroup"("tenantId" ASC, "listType" ASC, "name" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveListItem_tenantId_groupId_matchType_matchValue_key" ON "public"."SensitiveListItem"("tenantId" ASC, "groupId" ASC, "matchType" ASC, "matchValue" ASC);

-- CreateIndex
CREATE INDEX "SensitiveListItem_tenantId_matchType_matchValue_enabled_idx" ON "public"."SensitiveListItem"("tenantId" ASC, "matchType" ASC, "matchValue" ASC, "enabled" ASC);

-- CreateIndex
CREATE INDEX "SensitiveTerm_dimension_idx" ON "public"."SensitiveTerm"("dimension" ASC);

-- CreateIndex
CREATE INDEX "SensitiveTerm_term_idx" ON "public"."SensitiveTerm"("term" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "SensitiveTheme_tenantId_code_key" ON "public"."SensitiveTheme"("tenantId" ASC, "code" ASC);

-- CreateIndex
CREATE INDEX "SensitiveTheme_tenantId_enabled_idx" ON "public"."SensitiveTheme"("tenantId" ASC, "enabled" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "Tenant_code_key" ON "public"."Tenant"("code" ASC);

-- CreateIndex
CREATE INDEX "TenantEntitlement_tenantId_feature_idx" ON "public"."TenantEntitlement"("tenantId" ASC, "feature" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "TenantEntitlement_tenantId_feature_key" ON "public"."TenantEntitlement"("tenantId" ASC, "feature" ASC);

-- CreateIndex
CREATE INDEX "TenantPattern_tenantId_idx" ON "public"."TenantPattern"("tenantId" ASC);

-- CreateIndex
CREATE INDEX "TenantTerm_tenantId_idx" ON "public"."TenantTerm"("tenantId" ASC);

-- CreateIndex
CREATE INDEX "TenantTerm_text_idx" ON "public"."TenantTerm"("text" ASC);

-- CreateIndex
CREATE INDEX "TenantTermGroup_tenantId_idx" ON "public"."TenantTermGroup"("tenantId" ASC);

-- CreateIndex
CREATE INDEX "TenantTermGroupMember_termId_idx" ON "public"."TenantTermGroupMember"("termId" ASC);

-- CreateIndex
CREATE INDEX "UsageLog_serviceName_createdAt_idx" ON "public"."UsageLog"("serviceName" ASC, "createdAt" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "public"."User"("username" ASC);

-- CreateIndex
CREATE INDEX "UserSensitiveAnchor_groupId_idx" ON "public"."UserSensitiveAnchor"("groupId" ASC);

-- CreateIndex
CREATE INDEX "UserSensitiveContext_groupId_idx" ON "public"."UserSensitiveContext"("groupId" ASC);

-- CreateIndex
CREATE INDEX "UserSensitiveGroup_tenantId_idx" ON "public"."UserSensitiveGroup"("tenantId" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "UserSensitiveRule_groupId_key" ON "public"."UserSensitiveRule"("groupId" ASC);

-- AddForeignKey
ALTER TABLE "public"."AssetAnnotation" ADD CONSTRAINT "AssetAnnotation_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "public"."BookAsset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AssetRecognitionJob" ADD CONSTRAINT "AssetRecognitionJob_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "public"."BookAsset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."BookAsset" ADD CONSTRAINT "BookAsset_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "public"."ReviewTask"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."MachineReviewFeedback" ADD CONSTRAINT "MachineReviewFeedback_findingId_fkey" FOREIGN KEY ("findingId") REFERENCES "public"."MachineReviewFinding"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."MachineReviewFinding" ADD CONSTRAINT "MachineReviewFinding_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "public"."MachineReviewJob"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."MachineReviewFinding" ADD CONSTRAINT "MachineReviewFinding_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "public"."ReviewTask"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."MachineReviewJob" ADD CONSTRAINT "MachineReviewJob_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "public"."ReviewTask"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."OrderItem" ADD CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "public"."Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PlatformSensitiveAnchor" ADD CONSTRAINT "PlatformSensitiveAnchor_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "public"."PlatformSensitiveGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PlatformSensitiveAssignment" ADD CONSTRAINT "PlatformSensitiveAssignment_publishId_fkey" FOREIGN KEY ("publishId") REFERENCES "public"."PlatformSensitivePublish"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PlatformSensitiveContext" ADD CONSTRAINT "PlatformSensitiveContext_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "public"."PlatformSensitiveGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PlatformSensitiveLibraryRelease" ADD CONSTRAINT "PlatformSensitiveLibraryRelease_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PlatformSensitiveListItem" ADD CONSTRAINT "PlatformSensitiveListItem_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "public"."PlatformSensitiveListGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PlatformSensitiveRule" ADD CONSTRAINT "PlatformSensitiveRule_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "public"."PlatformSensitiveGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ReviewAttachment" ADD CONSTRAINT "ReviewAttachment_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "public"."ReviewRecord"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ReviewAttachment" ADD CONSTRAINT "ReviewAttachment_uploadSessionId_fkey" FOREIGN KEY ("uploadSessionId") REFERENCES "public"."UploadSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ReviewRecord" ADD CONSTRAINT "ReviewRecord_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "public"."ReviewTask"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."RiskFact" ADD CONSTRAINT "RiskFact_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "public"."ReviewTask"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."RiskSignal" ADD CONSTRAINT "RiskSignal_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "public"."ReviewRecord"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SensitiveLibraryRelease" ADD CONSTRAINT "SensitiveLibraryRelease_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SensitiveListItem" ADD CONSTRAINT "SensitiveListItem_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "public"."SensitiveListGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TenantEntitlement" ADD CONSTRAINT "TenantEntitlement_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TenantPattern" ADD CONSTRAINT "TenantPattern_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TenantTerm" ADD CONSTRAINT "TenantTerm_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TenantTermGroup" ADD CONSTRAINT "TenantTermGroup_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TenantTermGroupMember" ADD CONSTRAINT "TenantTermGroupMember_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "public"."TenantTermGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TenantTermGroupMember" ADD CONSTRAINT "TenantTermGroupMember_termId_fkey" FOREIGN KEY ("termId") REFERENCES "public"."TenantTerm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."User" ADD CONSTRAINT "User_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."UserSensitiveAnchor" ADD CONSTRAINT "UserSensitiveAnchor_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "public"."UserSensitiveGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."UserSensitiveContext" ADD CONSTRAINT "UserSensitiveContext_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "public"."UserSensitiveGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."UserSensitiveRule" ADD CONSTRAINT "UserSensitiveRule_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "public"."UserSensitiveGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

