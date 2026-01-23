/**
 * @typedef {Object} TaskRepo
 * @property {(args: { where: object }) => Promise<number>} countTasks
 * @property {(args: { where: object, orderBy: Array<object>, skip: number, take: number }) => Promise<Array<object>>} findTasks
 * @property {(args: { id: number }) => Promise<object|null>} findTaskById
 * @property {(args: { where: object, orderBy?: object }) => Promise<object|null>} findFirstTask
 * @property {(args: { data: object }) => Promise<object>} createTask
 * @property {(args: { id: number, data: object }) => Promise<object>} updateTask
 */

/** @type {TaskRepo} */
export const taskRepo = {};
