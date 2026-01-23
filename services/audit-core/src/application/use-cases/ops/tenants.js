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

export async function listTenants({ deps }) {
  const items = await deps.tenantRepo.findMany({
    orderBy: [{ id: "asc" }],
    select: {
      id: true,
      code: true,
      name: true,
      shortName: true,
      address: true,
      phone: true,
      contactName: true,
      contactEmail: true,
    },
  });
  return { status: 200, body: { items } };
}

export async function createTenant({ deps, req }) {
  const { code, name, shortName, address, phone, contactName, contactEmail } = req.body || {};
  if (!code || !name) {
    return { status: 400, body: { error: "code and name are required" } };
  }

  const tenant = await deps.tenantRepo.create({
    data: {
      code: String(code).trim(),
      name: String(name).trim(),
      shortName: shortName ? String(shortName).trim() : null,
      address: address ? String(address).trim() : null,
      phone: phone ? String(phone).trim() : null,
      contactName: contactName ? String(contactName).trim() : null,
      contactEmail: contactEmail ? String(contactEmail).trim() : null,
    },
  });

  await Promise.all(
    DEFAULT_FEATURES.map((feature) =>
      deps.tenantEntitlementRepo.upsert({
        where: { tenantId_feature: { tenantId: tenant.id, feature } },
        update: {},
        create: { tenantId: tenant.id, feature, enabled: false, quota: 0, usedCount: 0 },
      })
    )
  );

  return { status: 201, body: { tenant } };
}

export async function getTenant({ deps, req }) {
  const tenantId = Number(req.params.tenantId);
  if (!tenantId) {
    return { status: 400, body: { error: "tenantId is required" } };
  }

  const tenant = await deps.tenantRepo.findUnique({
    where: { id: tenantId },
    select: {
      id: true,
      code: true,
      name: true,
      shortName: true,
      address: true,
      phone: true,
      contactName: true,
      contactEmail: true,
    },
  });
  if (!tenant) {
    return { status: 404, body: { error: "tenant not found" } };
  }

  return { status: 200, body: { tenant } };
}

export async function updateTenant({ deps, req }) {
  const tenantId = Number(req.params.tenantId);
  if (!tenantId) {
    return { status: 400, body: { error: "tenantId is required" } };
  }

  const { name, shortName, address, phone, contactName, contactEmail } = req.body || {};

  const tenant = await deps.tenantRepo.update({
    where: { id: tenantId },
    data: {
      name: typeof name === "string" ? name.trim() : undefined,
      shortName: typeof shortName === "string" ? shortName.trim() : undefined,
      address: typeof address === "string" ? address.trim() : undefined,
      phone: typeof phone === "string" ? phone.trim() : undefined,
      contactName: typeof contactName === "string" ? contactName.trim() : undefined,
      contactEmail: typeof contactEmail === "string" ? contactEmail.trim() : undefined,
    },
    select: {
      id: true,
      code: true,
      name: true,
      shortName: true,
      address: true,
      phone: true,
      contactName: true,
      contactEmail: true,
    },
  });

  return { status: 200, body: { tenant } };
}

export async function listTenantEntitlements({ deps, req }) {
  const tenantId = Number(req.params.tenantId);
  if (!tenantId) {
    return { status: 400, body: { error: "tenantId is required" } };
  }

  const tenant = await deps.tenantRepo.findUnique({ where: { id: tenantId } });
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
      tenant: { id: tenant.id, code: tenant.code, name: tenant.name },
      entitlements: mergeEntitlements(entitlements),
    },
  };
}

export async function updateTenantEntitlement({ deps, req }) {
  const tenantId = Number(req.params.tenantId);
  const feature = String(req.params.feature || "").toUpperCase();
  if (!tenantId || !feature) {
    return { status: 400, body: { error: "tenantId and feature are required" } };
  }

  const tenant = await deps.tenantRepo.findUnique({ where: { id: tenantId } });
  if (!tenant) {
    return { status: 404, body: { error: "tenant not found" } };
  }

  const { enabled, quota } = req.body || {};
  const data = {
    enabled: typeof enabled === "boolean" ? enabled : false,
    quota: Number.isFinite(Number(quota)) ? Math.max(0, Number(quota)) : 0,
  };

  const entitlement = await deps.tenantEntitlementRepo.upsert({
    where: { tenantId_feature: { tenantId, feature } },
    create: { tenantId, feature, ...data },
    update: data,
    select: { feature: true, enabled: true, quota: true, usedCount: true },
  });

  return { status: 200, body: { ok: true, entitlement } };
}
