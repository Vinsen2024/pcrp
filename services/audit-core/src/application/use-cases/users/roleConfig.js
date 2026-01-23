export const TENANT_ALLOWED_ROLES = new Set([
  "TENANT_ADMIN",
  "TENANT_USER",
  "REVIEWER",
  "REVIEW_LEAD",
  "REVIEW_FINAL",
]);

export const PLATFORM_ROLES = new Set(["ADMIN", "OPS"]);

export function isTenantRole(role) {
  return TENANT_ALLOWED_ROLES.has(role);
}
