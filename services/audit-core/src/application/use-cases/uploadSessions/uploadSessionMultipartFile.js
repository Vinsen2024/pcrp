export async function uploadSessionMultipartFile({ deps, req }) {
  const { sessionId } = req.params;
  const session = await deps.attachmentRepo.findUploadSessionById({ id: sessionId });
  if (!session || session.expireAt < new Date()) {
    return { status: 400, body: { error: "session expired" } };
  }

  const file = req.file;
  if (!file) return { status: 400, body: { error: "file required" } };

  const stored = await deps.storageService.storeBuffer({
    buffer: file.buffer,
    fileName: file.originalname || "upload.jpg",
    mime: file.mimetype || "image/jpeg",
  });

  const att = await deps.attachmentRepo.createAttachment({
    data: {
      uploadSessionId: sessionId,
      cosKey: stored.cosKey,
      url: stored.url,
      mime: file.mimetype || "image/jpeg",
      size: stored.size,
    },
  });

  deps.uploadSessionNotifier.broadcastToSession({
    sessionId,
    payload: { type: "fileUploaded", data: att },
  });

  return { status: 200, body: att };
}
