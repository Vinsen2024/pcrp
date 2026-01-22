/**
 * @typedef {Object} ReviewRecordRepo
 * @property {(args: { where: object }) => Promise<number>} count
 * @property {(args: { where: object, orderBy: Array<object>, skip: number, take: number }) => Promise<Array<object>>} findManyWithTaskAndAttachments
 * @property {(args: { where: object, orderBy: Array<object>, take: number }) => Promise<Array<object>>} findManyWithTask
 * @property {(args: { id: number }) => Promise<object|null>} findUniqueWithTask
 * @property {(args: { id: number, data: object }) => Promise<object>} updateById
 */

/** @type {ReviewRecordRepo} */
export const reviewRecordRepo = {};
