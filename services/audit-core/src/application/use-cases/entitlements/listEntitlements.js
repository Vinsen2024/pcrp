const DEFAULT_FEATURES = [
  "AI",
  "VECTOR_FILTER",
  "PLATFORM_MASTER_DATA",
  "DASHBOARD",
  "MACHINE_REVIEW",
  "PLATFORM_MACHINE_REVIEW",
];

function mergeEntitlements(items) {
  const map = new Map(items.map((item) => [item.feature, item]));
  return DEFAULT_FEATURES.map((feature) => {
    const existing = map.get(feature);
    return existing || { feature, enabled: false, quota: 0, usedCount: 0 };
  });
}

export async function listEntitlements({ deps, req }) {
  const tenantId = req.user?.tenantId;
  if (!tenantId) {
    return { status: 400, body: { error: "tenant required" } };
  }

  const tenant = await deps.tenantRepo.findUnique({
    where: { id: tenantId },
    select: { id: true, code: true, name: true },
  });
  if (!tenant) {
    return { status: 404, body: { error: "tenant not found" } };
  }

  const entitlements = await deps.tenantEntitlementRepo.findMany({
    where: { tenantId },
    select: { feature: true, enabled: true, quota: true, usedCount: true },
    orderBy: [{ feature: "asc" }],
  });

  return {
    status: 200,
    body: {
      tenant,
      entitlements: mergeEntitlements(entitlements),
    },
  };
}
