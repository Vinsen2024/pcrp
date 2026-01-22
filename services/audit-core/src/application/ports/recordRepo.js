/**
 * @typedef {Object} RecordRepo
 * @property {(args: { taskIds: number[] }) => Promise<Array<object>>} findLatestRecordsByTaskIds
 * @property {(args: { taskId: number }) => Promise<number[]>} findRecordIdsByTaskId
 * @property {(args: { data: object }) => Promise<object>} createRecord
 */

/** @type {RecordRepo} */
export const recordRepo = {};
