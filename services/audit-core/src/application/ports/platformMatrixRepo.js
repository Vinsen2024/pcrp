/**
 * @typedef {Object} PlatformMatrixRepo
 * @property {(args: { tenantId: number|string }) => Promise<object|null>} findAssignmentWithPublish
 * @property {() => Promise<object|null>} findActivePublish
 * @property {() => Promise<Array<object>>} listEnabledGroupsWithAnchorsContextsRules
 * @property {() => Promise<Array<object>>} listGroupsWithAnchorsContextsRules
 * @property {(args: { data: object }) => Promise<object>} createGroup
 * @property {(args: { id: number }) => Promise<object|null>} findGroupById
 * @property {(args: { id: number }) => Promise<object>} updateGroup
 * @property {(args: { id: number }) => Promise<void>} deleteGroup
 * @property {(args: { data: Array<object> }) => Promise<void>} createAnchors
 * @property {(args: { where: object }) => Promise<object|null>} findAnchor
 * @property {(args: { id: number }) => Promise<void>} deleteAnchor
 * @property {(args: { data: Array<object> }) => Promise<void>} createContexts
 * @property {(args: { where: object }) => Promise<object|null>} findContext
 * @property {(args: { id: number }) => Promise<void>} deleteContext
 * @property {(args: { where: object, create: object, update: object }) => Promise<object>} upsertRule
 * @property {(args: { orderBy: Array<object> }) => Promise<Array<object>>} listPublishes
 * @property {(args: { since: Date }) => Promise<number>} countPublishesSince
 * @property {(args: { since: Date }) => Promise<number>} countAssignmentsSince
 * @property {() => Promise<object|null>} findLatestAssignment
 * @property {(args: { take: number }) => Promise<Array<object>>} listPublishesLimited
 * @property {(args: { take: number }) => Promise<Array<object>>} listAssignmentsLimited
 * @property {(args: { where: object, data: object }) => Promise<void>} deactivatePublishes
 * @property {(args: { data: object }) => Promise<object>} createPublish
 * @property {(args: { id: number }) => Promise<object|null>} findPublishById
 * @property {(args: { version: string }) => Promise<object|null>} findPublishByVersion
 * @property {(args: { where: object, create: object, update: object }) => Promise<object>} upsertAssignment
 */

/** @type {PlatformMatrixRepo} */
export const platformMatrixRepo = {};
