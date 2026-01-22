import { createAttachmentRepo } from "./attachmentRepo.prisma.js";
import { createAuditLogRepo } from "./auditLogRepo.prisma.js";
import { createBookRepo } from "./bookRepo.prisma.js";
import { createDecisionRepo } from "./decisionRepo.prisma.js";
import { createMachineReviewConfigRepo } from "./machineReviewConfigRepo.prisma.js";
import { createMachineReviewFeedbackRepo } from "./machineReviewFeedbackRepo.prisma.js";
import { createMachineReviewFindingRepo } from "./machineReviewFindingRepo.prisma.js";
import { createMachineReviewJobRepo } from "./machineReviewJobRepo.prisma.js";
import { createRecordRepo } from "./recordRepo.prisma.js";
import { createSignalRepo } from "./signalRepo.prisma.js";
import { createTaskRepo } from "./taskRepo.prisma.js";

export function createPrismaRepos(prisma) {
  const bookRepo = createBookRepo(prisma);
  const taskRepo = createTaskRepo(prisma);
  const recordRepo = createRecordRepo(prisma);
  const attachmentRepo = createAttachmentRepo(prisma);
  const decisionRepo = createDecisionRepo(prisma);
  const signalRepo = createSignalRepo(prisma);
  const auditLogRepo = createAuditLogRepo(prisma);
  const machineReviewConfigRepo = createMachineReviewConfigRepo(prisma);
  const machineReviewJobRepo = createMachineReviewJobRepo(prisma);
  const machineReviewFindingRepo = createMachineReviewFindingRepo(prisma);
  const machineReviewFeedbackRepo = createMachineReviewFeedbackRepo(prisma);

  return {
    bookRepo,
    taskRepo,
    recordRepo,
    attachmentRepo,
    decisionRepo,
    signalRepo,
    auditLogRepo,
    machineReviewConfigRepo,
    machineReviewJobRepo,
    machineReviewFindingRepo,
    machineReviewFeedbackRepo
  };
}
