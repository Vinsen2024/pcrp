/**
 * @typedef {Object} MachineReviewJobRepo
 * @property {(args: { where: object }) => Promise<number>} count
 * @property {(args: { where: object, orderBy: Array<object>, skip: number, take: number }) => Promise<Array<object>>} findMany
 */

/** @type {MachineReviewJobRepo} */
export const machineReviewJobRepo = {};
