/**
 * @typedef {Object} TenantRepo
 * @property {(args: { where: object, select?: object }) => Promise<object|null>} findUnique
 * @property {(args: { orderBy?: Array<object>, select?: object }) => Promise<Array<object>>} findMany
 * @property {(args: { data: object }) => Promise<object>} create
 * @property {(args: { where: object, data: object, select?: object }) => Promise<object>} update
 */

/** @type {TenantRepo} */
export const tenantRepo = {};
