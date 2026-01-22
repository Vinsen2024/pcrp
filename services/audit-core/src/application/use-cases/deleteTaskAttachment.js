export async function deleteTaskAttachment({ deps, req }) {
  const { taskRepo, attachmentRepo, recordRepo } = deps;
  const taskId = Number(req.params.taskId);
  const attachmentId = Number(req.params.attachmentId);
  const task = await taskRepo.findTaskById({ id: taskId });
  if (!task) return { status: 404, error: "task not found" };

  const attachment = await attachmentRepo.findAttachmentById({ id: attachmentId });
  if (!attachment) return { status: 404, error: "attachment not found" };

  const sessionIds = await attachmentRepo.findUploadSessionIdsByTaskId({ taskId });
  const recordIds = await recordRepo.findRecordIdsByTaskId({ taskId });

  const allowed =
    (attachment.uploadSessionId && sessionIds.includes(attachment.uploadSessionId)) ||
    (attachment.recordId && recordIds.includes(attachment.recordId));

  if (!allowed) return { status: 403, error: "attachment not linked to task" };

  await attachmentRepo.deleteAttachment({ id: attachmentId });
  return { ok: true };
}
