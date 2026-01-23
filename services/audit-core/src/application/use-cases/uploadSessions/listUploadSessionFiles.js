export async function listUploadSessionFiles({ deps, req }) {
  const { sessionId } = req.params;
  const files = await deps.attachmentRepo.findAttachmentsByUploadSessionId({ uploadSessionId: sessionId });
  return { status: 200, body: files };
}
