/**
 * @typedef {Object} PlatformMatrixRepo
 * @property {(args: { tenantId: number|string }) => Promise<object|null>} findAssignmentWithPublish
 * @property {() => Promise<object|null>} findActivePublish
 * @property {() => Promise<Array<object>>} listEnabledGroupsWithAnchorsContextsRules
 */

/** @type {PlatformMatrixRepo} */
export const platformMatrixRepo = {};
