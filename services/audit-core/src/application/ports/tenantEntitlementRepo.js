/**
 * @typedef {Object} TenantEntitlementRepo
 * @property {(args: { tenantId: number|string, feature: string }) => Promise<object|null>} findByTenantAndFeature
 * @property {(args: { where: object, select?: object, orderBy?: Array<object> }) => Promise<Array<object>>} findMany
 */

/** @type {TenantEntitlementRepo} */
export const tenantEntitlementRepo = {};
