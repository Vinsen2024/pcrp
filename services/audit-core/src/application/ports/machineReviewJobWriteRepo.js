/**
 * @typedef {Object} MachineReviewJobWriteRepo
 * @property {(args: { data: object }) => Promise<object>} createJob
 * @property {(args: { id: number, data: object }) => Promise<object>} updateJob
 */

/** @type {MachineReviewJobWriteRepo} */
export const machineReviewJobWriteRepo = {};
