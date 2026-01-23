export async function uploadSessionBase64File({ deps, req }) {
  const { sessionId } = req.params;
  const session = await deps.attachmentRepo.findUploadSessionById({ id: sessionId });
  if (!session || session.expireAt < new Date()) {
    return { status: 400, body: { error: "session expired" } };
  }

  const { fileBase64, fileName, mime } = req.body;
  if (!fileBase64) return { status: 400, body: { error: "fileBase64 required" } };

  const base64 = String(fileBase64).includes(",") ? String(fileBase64).split(",")[1] : String(fileBase64);
  const buffer = Buffer.from(base64, "base64");

  const stored = await deps.storageService.storeBuffer({
    buffer,
    fileName: fileName || "upload.jpg",
    mime: mime || "image/jpeg",
  });

  const att = await deps.attachmentRepo.createAttachment({
    data: {
      uploadSessionId: sessionId,
      cosKey: stored.cosKey,
      url: stored.url,
      mime: mime || "image/jpeg",
      size: stored.size,
    },
  });

  deps.uploadSessionNotifier.broadcastToSession({
    sessionId,
    payload: { type: "fileUploaded", data: att },
  });

  return { status: 200, body: att };
}
