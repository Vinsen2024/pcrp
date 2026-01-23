import { v4 as uuidv4 } from "uuid";

export async function createUploadSession({ deps, req }) {
  const { taskId } = req.body;
  const boundTaskId = Number(taskId);
  if (!Number.isFinite(boundTaskId)) {
    return { status: 400, body: { error: "taskId required" } };
  }

  const now = new Date();
  const existing = await deps.attachmentRepo.findActiveUploadSessionByTaskId({
    boundTaskId,
    now,
  });
  if (existing) {
    const baseUrl = process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3000}`;
    const mobileUrl = `${baseUrl}/m/upload?sessionId=${existing.id}`;
    return {
      status: 200,
      body: { sessionId: existing.id, mobileUrl, expireAt: existing.expireAt },
    };
  }

  const sessionId = uuidv4();
  const expireAt = new Date(Date.now() + 10 * 60 * 1000);

  await deps.attachmentRepo.createUploadSession({
    data: { id: sessionId, expireAt, boundTaskId, createdBy: req.user.username },
  });

  const baseUrl = process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3000}`;
  const mobileUrl = `${baseUrl}/m/upload?sessionId=${sessionId}`;

  return { status: 200, body: { sessionId, mobileUrl, expireAt } };
}
