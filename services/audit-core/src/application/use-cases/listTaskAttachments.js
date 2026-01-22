export async function listTaskAttachments({ deps, req }) {
  const { taskRepo, attachmentRepo, recordRepo } = deps;
  const taskId = Number(req.params.taskId);
  const task = await taskRepo.findTaskById({ id: taskId });
  if (!task) return { status: 404, error: "task not found" };

  const sessionIds = await attachmentRepo.findUploadSessionIdsByTaskId({ taskId });
  const recordIds = await recordRepo.findRecordIdsByTaskId({ taskId });

  if (sessionIds.length === 0 && recordIds.length === 0) {
    return [];
  }

  const attachments = await attachmentRepo.findAttachmentsBySessionIdsOrRecordIds({
    sessionIds,
    recordIds
  });

  return attachments;
}
