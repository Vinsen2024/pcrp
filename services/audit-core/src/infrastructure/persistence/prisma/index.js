import { createAttachmentRepo } from "./attachmentRepo.prisma.js";
import { createAuditLogRepo } from "./auditLogRepo.prisma.js";
import { createBookRepo } from "./bookRepo.prisma.js";
import { createDecisionRepo } from "./decisionRepo.prisma.js";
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

  return {
    bookRepo,
    taskRepo,
    recordRepo,
    attachmentRepo,
    decisionRepo,
    signalRepo,
    auditLogRepo
  };
}
