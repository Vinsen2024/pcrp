/**
 * @typedef {Object} TenantEntitlementRepo
 * @property {(args: { tenantId: number|string, feature: string }) => Promise<object|null>} findByTenantAndFeature
 * @property {(args: { where: object, select?: object, orderBy?: Array<object> }) => Promise<Array<object>>} findMany
 * @property {(args: { where: object, create: object, update: object, select?: object }) => Promise<object>} upsert
 */

/** @type {TenantEntitlementRepo} */
export const tenantEntitlementRepo = {};
