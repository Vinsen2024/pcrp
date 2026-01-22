/**
 * @typedef {Object} SensitiveTermRepo
 * @property {() => Promise<Array<object>>} listEnabledTerms
 * @property {(args: { where: object }) => Promise<number>} count
 * @property {(args: { where: object, orderBy: Array<object>, skip: number, take: number }) => Promise<Array<object>>} findMany
 * @property {(args: { data: object }) => Promise<object>} create
 * @property {(args: { id: number }) => Promise<object|null>} findUniqueById
 * @property {(args: { id: number, data: object }) => Promise<object>} updateById
 * @property {(args: { id: number }) => Promise<object>} deleteById
 * @property {(args: { data: Array<object> }) => Promise<{ count: number }>} createMany
 */

/** @type {SensitiveTermRepo} */
export const sensitiveTermRepo = {};
