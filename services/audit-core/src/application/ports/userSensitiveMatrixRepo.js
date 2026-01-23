/**
 * @typedef {Object} UserSensitiveMatrixRepo
 * @property {(args: { tenantId: string }) => Promise<Array<object>>} listGroups
 * @property {(args: { tenantId: string, id: number }) => Promise<object|null>} findGroupById
 * @property {(args: { data: object }) => Promise<object>} createGroup
 * @property {(args: { id: number, data: object }) => Promise<object>} updateGroup
 * @property {(args: { id: number }) => Promise<void>} deleteGroup
 * @property {(args: { data: Array<object> }) => Promise<void>} createAnchors
 * @property {(args: { id: number }) => Promise<void>} deleteAnchor
 * @property {(args: { data: Array<object> }) => Promise<void>} createContexts
 * @property {(args: { id: number }) => Promise<void>} deleteContext
 * @property {(args: { where: object, create: object, update: object }) => Promise<object>} upsertRule
 * @property {(args: { where: object }) => Promise<object|null>} findAnchor
 * @property {(args: { where: object }) => Promise<object|null>} findContext
 */

/** @type {UserSensitiveMatrixRepo} */
export const userSensitiveMatrixRepo = {};
