/**
 * @typedef {Object} MachineReviewJobRepo
 * @property {(args: { where: object }) => Promise<number>} count
 * @property {(args: { where: object, orderBy: Array<object>, skip: number, take: number }) => Promise<Array<object>>} findMany
 * @property {(args: { data: object }) => Promise<object>} create
 * @property {(args: { where: object, data: object }) => Promise<object>} update
 */

/** @type {MachineReviewJobRepo} */
export const machineReviewJobRepo = {};
