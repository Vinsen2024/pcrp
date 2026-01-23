/**
 * @typedef {Object} MachineReviewFindingRepo
 * @property {(args: { where: object, orderBy: Array<object> }) => Promise<Array<object>>} findManyWithFeedbacks
 * @property {(args: { id: number }) => Promise<object|null>} findById
 * @property {(args: { data: Array<object> }) => Promise<void>} createMany
 */

/** @type {MachineReviewFindingRepo} */
export const machineReviewFindingRepo = {};
