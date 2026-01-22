/**
 * @typedef {Object} MachineReviewFindingRepo
 * @property {(args: { where: object, orderBy: Array<object> }) => Promise<Array<object>>} findManyWithFeedbacks
 * @property {(args: { id: number }) => Promise<object|null>} findById
 */

/** @type {MachineReviewFindingRepo} */
export const machineReviewFindingRepo = {};
