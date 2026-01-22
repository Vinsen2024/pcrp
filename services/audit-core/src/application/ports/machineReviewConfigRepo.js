/**
 * @typedef {Object} MachineReviewConfigRepo
 * @property {() => Promise<object|null>} findFirst
 * @property {() => Promise<object>} createDefault
 * @property {(args: { id: number, data: object }) => Promise<object>} updateById
 */

/** @type {MachineReviewConfigRepo} */
export const machineReviewConfigRepo = {};
