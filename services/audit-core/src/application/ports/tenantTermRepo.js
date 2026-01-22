/**
 * @typedef {Object} TenantTermRepo
 * @property {(args: { tenantId: number|string, query?: string }) => Promise<Array<object>>} findManyByTenant
 * @property {(args: { data: object, select?: object }) => Promise<object>} create
 * @property {(args: { tenantId: number|string, id: number }) => Promise<object|null>} findFirstByTenantAndId
 */

/** @type {TenantTermRepo} */
export const tenantTermRepo = {};
