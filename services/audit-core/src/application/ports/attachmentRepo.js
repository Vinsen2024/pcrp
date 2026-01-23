/**
 * @typedef {Object} AttachmentRepo
 * @property {(args: { taskId: number }) => Promise<string[]>} findUploadSessionIdsByTaskId
 * @property {(args: { boundTaskId: number, now: Date }) => Promise<object|null>} findActiveUploadSessionByTaskId
 * @property {(args: { data: object }) => Promise<object>} createUploadSession
 * @property {(args: { id: string }) => Promise<object|null>} findUploadSessionById
 * @property {(args: { uploadSessionId: string }) => Promise<Array<object>>} findAttachmentsByUploadSessionId
 * @property {(args: { sessionIds: string[], recordIds: number[] }) => Promise<Array<object>>} findAttachmentsBySessionIdsOrRecordIds
 * @property {(args: { id: number }) => Promise<object|null>} findAttachmentById
 * @property {(args: { data: object }) => Promise<object>} createAttachment
 * @property {(args: { id: number }) => Promise<void>} deleteAttachment
 * @property {(args: { uploadSessionId: string, recordId: number }) => Promise<void>} attachSessionToRecord
 */

/** @type {AttachmentRepo} */
export const attachmentRepo = {};
