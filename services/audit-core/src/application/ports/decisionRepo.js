/**
 * @typedef {Object} DecisionRepo
 * @property {(args: { data: object }) => Promise<object>} createDecision
 * @property {(args: { where: object }) => Promise<number>} count
 * @property {(args: { where: object, orderBy: Array<object>, skip?: number, take?: number, select?: object }) => Promise<Array<object>>} findMany
 * @property {(args: { isbn: string }) => Promise<object|null>} findLatestByIsbn
 * @property {(args: { recordId: number }) => Promise<object|null>} findFirstByRecordId
 * @property {(args: { id: number, data: object }) => Promise<object>} updateById
 */

/** @type {DecisionRepo} */
export const decisionRepo = {};
