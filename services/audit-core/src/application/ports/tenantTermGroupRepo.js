/**
 * @typedef {Object} TenantTermGroupRepo
 * @property {(args: { tenantId: number|string }) => Promise<Array<object>>} findManyByTenant
 * @property {(args: { data: object }) => Promise<object>} create
 * @property {(args: { tenantId: number|string, id: number }) => Promise<object|null>} findFirstByTenantAndId
 * @property {(args: { tenantId: number|string, id: number }) => Promise<object|null>} findFirstByTenantAndIdWithMembers
 * @property {(args: { id: number, data: object }) => Promise<object>} updateById
 * @property {(args: { id: number }) => Promise<object>} deleteById
 * @property {(args: { groupId: number, termId: number }) => Promise<object>} upsertMember
 * @property {(args: { groupId: number, termId: number }) => Promise<object>} deleteMember
 */

/** @type {TenantTermGroupRepo} */
export const tenantTermGroupRepo = {};
