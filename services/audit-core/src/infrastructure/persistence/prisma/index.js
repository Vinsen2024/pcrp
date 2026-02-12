import { createAttachmentRepo } from "./attachmentRepo.prisma.js";
import { createAssetRepo } from "./assetRepo.prisma.js";
import { createAssetAnnotationRepo } from "./assetAnnotationRepo.prisma.js";
import { createAssetRecognitionJobRepo } from "./assetRecognitionJobRepo.prisma.js";
import { createAuditLogRepo } from "./auditLogRepo.prisma.js";
import { createBookRepo } from "./bookRepo.prisma.js";
import { createDictRepo } from "./dictRepo.prisma.js";
import { createDecisionRepo } from "./decisionRepo.prisma.js";
import { createDecisionHistoryRepo } from "./decisionHistoryRepo.prisma.js";
import { createMachineReviewConfigRepo } from "./machineReviewConfigRepo.prisma.js";
import { createMachineReviewFeedbackRepo } from "./machineReviewFeedbackRepo.prisma.js";
import { createMachineReviewFindingRepo } from "./machineReviewFindingRepo.prisma.js";
import { createMachineReviewJobRepo } from "./machineReviewJobRepo.prisma.js";
import { createMachineReviewFindingWriteRepo } from "./machineReviewFindingWriteRepo.prisma.js";
import { createMachineReviewRuleDraftRepo } from "./machineReviewRuleDraftRepo.prisma.js";
import { createMachineReviewJobWriteRepo } from "./machineReviewJobWriteRepo.prisma.js";
import { createPlatformMatrixRepo } from "./platformMatrixRepo.prisma.js";
import { createPlatformSensitiveLibraryRepo } from "./platformSensitiveLibraryRepo.prisma.js";
import { createPlatformSensitiveListRepo } from "./platformSensitiveListRepo.prisma.js";
import { createPlatformSensitiveEntityRepo } from "./platformSensitiveEntityRepo.prisma.js";
import { createPlatformSensitiveThemeRepo } from "./platformSensitiveThemeRepo.prisma.js";
import { createRecordRepo } from "./recordRepo.prisma.js";
import { createReviewDecisionEventRepo } from "./reviewDecisionEventRepo.prisma.js";
import { createReviewRecordRepo } from "./reviewRecordRepo.prisma.js";
import { createRiskFactRepo } from "./riskFactRepo.prisma.js";
import { createRiskSignalRepo } from "./riskSignalRepo.prisma.js";
import { createTaxonomyRepo } from "./taxonomyRepo.prisma.js";
import { createRuleBundleRepo } from "./ruleBundleRepo.prisma.js";
import { createSensitiveTermRepo } from "./sensitiveTermRepo.prisma.js";
import { createSensitiveLibraryRepo } from "./sensitiveLibraryRepo.prisma.js";
import { createSensitiveListRepo } from "./sensitiveListRepo.prisma.js";
import { createSensitivePendingRepo } from "./sensitivePendingRepo.prisma.js";
import { createSensitiveEntityRepo } from "./sensitiveEntityRepo.prisma.js";
import { createSensitiveThemeRepo } from "./sensitiveThemeRepo.prisma.js";
import { createSignalRepo } from "./signalRepo.prisma.js";
import { createTaskRepo } from "./taskRepo.prisma.js";
import { createTenantPatternRepo } from "./tenantPatternRepo.prisma.js";
import { createTenantTermGroupRepo } from "./tenantTermGroupRepo.prisma.js";
import { createTenantTermRepo } from "./tenantTermRepo.prisma.js";
import { createTenantEntitlementRepo } from "./tenantEntitlementRepo.prisma.js";
import { createUserMatrixRepo } from "./userMatrixRepo.prisma.js";
import { createUserRepo } from "./userRepo.prisma.js";
import { createTenantRepo } from "./tenantRepo.prisma.js";
import { createUserSensitiveMatrixRepo } from "./userSensitiveMatrixRepo.prisma.js";
import { createUsageLogRepo } from "./usageLogRepo.prisma.js";
export function createPrismaRepos(prisma) {
  const bookRepo = createBookRepo(prisma);
  const dictRepo = createDictRepo(prisma);
  const taskRepo = createTaskRepo(prisma);
  const recordRepo = createRecordRepo(prisma);
  const reviewRecordRepo = createReviewRecordRepo(prisma);
  const attachmentRepo = createAttachmentRepo(prisma);
  const assetRepo = createAssetRepo(prisma);
  const assetAnnotationRepo = createAssetAnnotationRepo(prisma);
  const assetRecognitionJobRepo = createAssetRecognitionJobRepo(prisma);
  const decisionRepo = createDecisionRepo(prisma);
  const decisionHistoryRepo = createDecisionHistoryRepo(prisma);
  const reviewDecisionEventRepo = createReviewDecisionEventRepo(prisma);
  const signalRepo = createSignalRepo(prisma);
  const auditLogRepo = createAuditLogRepo(prisma);
  const tenantPatternRepo = createTenantPatternRepo(prisma);
  const tenantTermRepo = createTenantTermRepo(prisma);
  const tenantTermGroupRepo = createTenantTermGroupRepo(prisma);
  const machineReviewConfigRepo = createMachineReviewConfigRepo(prisma);
  const machineReviewJobRepo = createMachineReviewJobRepo(prisma);
  const machineReviewFindingRepo = createMachineReviewFindingRepo(prisma);
  const machineReviewFeedbackRepo = createMachineReviewFeedbackRepo(prisma);
  const machineReviewJobWriteRepo = createMachineReviewJobWriteRepo(prisma);
  const machineReviewFindingWriteRepo = createMachineReviewFindingWriteRepo(prisma);
  const machineReviewRuleDraftRepo = createMachineReviewRuleDraftRepo(prisma);
  const tenantEntitlementRepo = createTenantEntitlementRepo(prisma);
  const sensitiveTermRepo = createSensitiveTermRepo(prisma);
  const sensitiveLibraryRepo = createSensitiveLibraryRepo(prisma);
  const sensitiveListRepo = createSensitiveListRepo(prisma);
  const sensitivePendingRepo = createSensitivePendingRepo(prisma);
  const sensitiveEntityRepo = createSensitiveEntityRepo(prisma);
  const sensitiveThemeRepo = createSensitiveThemeRepo(prisma);
  const platformSensitiveLibraryRepo = createPlatformSensitiveLibraryRepo(prisma);
  const platformSensitiveListRepo = createPlatformSensitiveListRepo(prisma);
  const platformSensitiveEntityRepo = createPlatformSensitiveEntityRepo(prisma);
  const platformSensitiveThemeRepo = createPlatformSensitiveThemeRepo(prisma);
  const riskFactRepo = createRiskFactRepo(prisma);
  const riskSignalRepo = createRiskSignalRepo(prisma);
  const taxonomyRepo = createTaxonomyRepo(prisma);
  const ruleBundleRepo = createRuleBundleRepo(prisma);
  const platformMatrixRepo = createPlatformMatrixRepo(prisma);
  const userMatrixRepo = createUserMatrixRepo(prisma);
  const userRepo = createUserRepo(prisma);
  const tenantRepo = createTenantRepo(prisma);
  const userSensitiveMatrixRepo = createUserSensitiveMatrixRepo(prisma);
  const usageLogRepo = createUsageLogRepo(prisma);

  return {
    bookRepo,
    dictRepo,
    taskRepo,
    recordRepo,
    reviewRecordRepo,
    attachmentRepo,
    assetRepo,
    assetAnnotationRepo,
    assetRecognitionJobRepo,
    decisionRepo,
    decisionHistoryRepo,
    reviewDecisionEventRepo,
    signalRepo,
    auditLogRepo,
    tenantPatternRepo,
    tenantTermRepo,
    tenantTermGroupRepo,
    machineReviewConfigRepo,
    machineReviewJobRepo,
    machineReviewFindingRepo,
    machineReviewFeedbackRepo,
    machineReviewJobWriteRepo,
    machineReviewFindingWriteRepo,
    machineReviewRuleDraftRepo,
    tenantEntitlementRepo,
    sensitiveTermRepo,
    sensitiveLibraryRepo,
    sensitiveListRepo,
    sensitivePendingRepo,
    sensitiveEntityRepo,
    sensitiveThemeRepo,
    platformSensitiveLibraryRepo,
    platformSensitiveListRepo,
    platformSensitiveEntityRepo,
    platformSensitiveThemeRepo,
    riskFactRepo,
    riskSignalRepo,
    taxonomyRepo,
    ruleBundleRepo,
    platformMatrixRepo,
    userMatrixRepo,
    userRepo,
    tenantRepo,
    userSensitiveMatrixRepo,
    usageLogRepo
  };
}
