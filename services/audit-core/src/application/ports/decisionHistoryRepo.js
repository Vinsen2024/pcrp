/**
 * @typedef {Object} DecisionHistoryRepo
 * @property {(args: { data: object }) => Promise<object>} createHistory
 * @property {(args: { taskId: number }) => Promise<Array<object>>} findByTaskId
 */

/** @type {DecisionHistoryRepo} */
export const decisionHistoryRepo = {};
