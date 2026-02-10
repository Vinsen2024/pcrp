export function safeParseJson(raw, fallback = null) {
  if (!raw || typeof raw !== "string") return fallback;
  try {
    return JSON.parse(raw);
  } catch (_error) {
    return fallback;
  }
}

export async function loadUserMatrixGroups(deps, tenantId) {
  if (!tenantId) return [];
  return deps.userMatrixRepo.listEnabledUserGroups({ tenantId });
}

export async function loadPlatformMatrixGroups(deps, tenantId) {
  const assignment = tenantId
    ? await deps.platformMatrixRepo.findAssignmentWithPublish({ tenantId })
    : null;
  const publish = assignment?.publish
    || await deps.platformMatrixRepo.findActivePublish();
  if (!publish) return { groups: [], version: null };

  const groups = await deps.platformMatrixRepo.listEnabledGroupsWithAnchorsContextsRules();
  return { groups, version: publish.version };
}

export async function resolveMatrixRules(deps, tenantId) {
  const userGroups = await loadUserMatrixGroups(deps, tenantId);
  if (userGroups.length > 0) {
    return { scope: "user", version: `user-${tenantId}`, groups: userGroups };
  }
  const platform = await loadPlatformMatrixGroups(deps, tenantId);
  if (platform.groups.length > 0) {
    return { scope: "platform", version: platform.version, groups: platform.groups };
  }
  return null;
}

export async function ensureConfig(deps) {
  const existing = await deps.machineReviewConfigRepo.findFirst();
  if (existing) return existing;
  return deps.machineReviewConfigRepo.createDefault();
}

export async function getStandardizeOptions(deps) {
  const config = await ensureConfig(deps);
  return {
    enableNFKC: config?.textStandardizeEnableNFKC === true,
    enableHans: config?.textStandardizeEnableHansConversion === true,
    enablePunctGapFold: config?.textStandardizeEnablePunctGapFold === true,
  };
}
