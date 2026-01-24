/**
 * @typedef {Object} DecisionRepo
 * @property {(args: { data: object }) => Promise<object>} createDecision
 * @property {(args: { data: object }) => Promise<object>} createSubmitted
 * @property {(args: { where: object }) => Promise<number>} count
 * @property {(args: { where: object, orderBy?: Array<object>, skip?: number, take?: number, select?: object }) => Promise<Array<object>>} findMany
 * @property {(args: { taskId: number }) => Promise<object|null>} findDraftByTaskId
 * @property {(args: { taskId: number }) => Promise<object|null>} findLatestSubmittedByTaskId
 * @property {(args: { taskIds: number[] }) => Promise<Array<object>>} findLatestSubmittedByTaskIds
 * @property {(args: { taskIds: number[] }) => Promise<Array<object>>} findDraftsByTaskIds
 * @property {(args: { taskId: number, create: object, update: object }) => Promise<{decision: object, created: boolean}>} upsertDraftByTaskId
 * @property {(args: { taskId: number, data: object }) => Promise<object|null>} submitDraft
 * @property {(args: { taskId: number, data: object }) => Promise<{error?: string, decision?: object}>} updateSubmittedUnlocked
 * @property {(args: { id: number }) => Promise<object|null>} findById
 * @property {(args: { id: number }) => Promise<object|null>} markConsumedIfNeeded
 * @property {(args: { bookId: number }) => Promise<Array<object>>} findPassForeverCandidates
 * @property {(args: { id: number, data: object }) => Promise<object>} updateById
 */

/** @type {DecisionRepo} */
export const decisionRepo = {};
