/**
 * @typedef {Object} RiskSignalRepo
 * @property {(args: { data: Array<object> }) => Promise<{ count: number }>} createManySignals
 * @property {(args: { where: object }) => Promise<number>} count
 * @property {(args: { where: object, orderBy: Array<object>, skip?: number, take?: number }) => Promise<Array<object>>} findMany
 */

/** @type {RiskSignalRepo} */
export const riskSignalRepo = {};
