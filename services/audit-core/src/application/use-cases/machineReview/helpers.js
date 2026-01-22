export function safeParseJson(raw, fallback = null) {
  if (!raw || typeof raw !== "string") return fallback;
  try {
    return JSON.parse(raw);
  } catch (_error) {
    return fallback;
  }
}

export async function loadUserMatrixGroups(prisma, tenantId) {
  if (!tenantId) return [];
  return prisma.userSensitiveGroup.findMany({
    where: { tenantId, enabled: true },
    include: { anchors: true, contexts: true, rule: true },
  });
}

export async function loadPlatformMatrixGroups(prisma, tenantId) {
  const assignment = tenantId
    ? await prisma.platformSensitiveAssignment.findFirst({
        where: { tenantId },
        include: { publish: true },
      })
    : null;
  const publish = assignment?.publish
    || await prisma.platformSensitivePublish.findFirst({ where: { active: true } });
  if (!publish) return { groups: [], version: null };

  const groups = await prisma.platformSensitiveGroup.findMany({
    where: { enabled: true },
    include: { anchors: true, contexts: true, rule: true },
  });
  return { groups, version: publish.version };
}

export async function resolveMatrixRules(prisma, tenantId) {
  const userGroups = await loadUserMatrixGroups(prisma, tenantId);
  if (userGroups.length > 0) {
    return { scope: "user", version: `user-${tenantId}`, groups: userGroups };
  }
  const platform = await loadPlatformMatrixGroups(prisma, tenantId);
  if (platform.groups.length > 0) {
    return { scope: "platform", version: platform.version, groups: platform.groups };
  }
  return null;
}

export async function ensureConfig(prismaOrDeps) {
  const repo = prismaOrDeps?.machineReviewConfigRepo;
  if (repo) {
    const existing = await repo.findFirst();
    if (existing) return existing;
    return repo.createDefault();
  }
  const existing = await prismaOrDeps.machineReviewConfig.findFirst();
  if (existing) return existing;
  return prismaOrDeps.machineReviewConfig.create({
    data: { enabled: true, autoRun: true, quota: 0, usedCount: 0 }
  });
}
