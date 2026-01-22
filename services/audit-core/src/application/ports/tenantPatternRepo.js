/**
 * @typedef {Object} TenantPatternRepo
 * @property {(args: { tenantId: number|string }) => Promise<Array<object>>} findManyByTenant
 * @property {(args: { tenantId: number|string }) => Promise<Array<object>>} findManyEnabledByTenant
 * @property {(args: { data: object }) => Promise<object>} create
 * @property {(args: { tenantId: number|string, id: number }) => Promise<object|null>} findFirstByTenantAndId
 * @property {(args: { id: number, data: object }) => Promise<object>} updateById
 * @property {(args: { id: number }) => Promise<object>} deleteById
 */

/** @type {TenantPatternRepo} */
export const tenantPatternRepo = {};
