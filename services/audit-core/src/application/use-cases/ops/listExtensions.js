import { EXTENSIONS_REGISTRY } from "../../../entrypoints/http/extensions/index.js";

function resolveUserEntitlementStatus(user, entitlement) {
  const required = String(entitlement || "").toUpperCase();
  const list = user?.entitlements || user?.permissions;
  if (Array.isArray(list)) {
    const normalized = list.map((item) => String(item || "").toUpperCase());
    return { userHasEntitlement: normalized.includes(required) };
  }
  if (list && typeof list === "object") {
    const value = list[required] ?? list[entitlement];
    if (typeof value === "boolean") return { userHasEntitlement: value };
  }
  return {
    userHasEntitlement: "unknown",
    userHasEntitlementReason: "User entitlements are not available on req.user",
  };
}

export async function listExtensions({ req }) {
  const items = EXTENSIONS_REGISTRY.map((item) => ({
    serviceName: item.serviceName,
    path: item.path,
    requiredEntitlement: item.entitlement,
    ...resolveUserEntitlementStatus(req.user, item.entitlement),
  }));
  return { status: 200, body: { items } };
}
