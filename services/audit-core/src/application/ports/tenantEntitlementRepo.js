/**
 * @typedef {Object} TenantEntitlementRepo
 * @property {(args: { tenantId: number|string, feature: string }) => Promise<object|null>} findByTenantAndFeature
 */

/** @type {TenantEntitlementRepo} */
export const tenantEntitlementRepo = {};
