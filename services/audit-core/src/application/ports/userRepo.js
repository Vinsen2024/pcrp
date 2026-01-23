/**
 * @typedef {Object} UserRepo
 * @property {(args: { where: object, orderBy?: object, select?: object }) => Promise<Array<object>>} findMany
 * @property {(args: { where: object, include?: object, select?: object }) => Promise<object|null>} findUnique
 * @property {(args: { data: object, select?: object }) => Promise<object>} create
 * @property {(args: { where: object, data: object, select?: object }) => Promise<object>} update
 * @property {(args: { where: object }) => Promise<number>} count
 */

/** @type {UserRepo} */
export const userRepo = {};
