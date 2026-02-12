import { buildElementProfiles, selectorMatchesElement } from './coverageImpact.js';

const coverageCache = new Map();

function getCacheKey(bundleId, ruleId, limit) {
  return `${bundleId}:${ruleId}:${limit}`;
}

export async function getRuleCoverage({ deps, req }) {
  const tenantId = Number(req?.user?.tenantId || 0);
  const ruleId = String(req?.params?.ruleId || '').trim();
  const limit = Math.min(100, Math.max(1, Number(req?.query?.limit || 20)));
  if (!tenantId) return { status: 400, error: 'tenantId is required' };
  if (!ruleId) return { status: 400, error: 'ruleId is required' };

  const active = await deps.ruleBundleRepo.findActive({ tenantId });
  if (!active) return { ok: true, coveredCount: 0, sampleElements: [], bundleId: null, bundleVersion: null };
  const key = getCacheKey(active.id, ruleId, limit);
  if (coverageCache.has(key)) return { ok: true, ...coverageCache.get(key), bundleId: active.id, bundleVersion: active.version, cached: true };

  const rules = Array.isArray(active?.payloadJson?.rules) ? active.payloadJson.rules : [];
  const targetRule = rules.find((item) => String(item?.ruleId) === ruleId);
  if (!targetRule) return { status: 404, error: 'rule not found in active bundle' };

  const profiles = buildElementProfiles(active?.payloadJson?.elements || {});
  const matched = profiles.filter((profile) => selectorMatchesElement(targetRule.selector || {}, profile).matched);
  const sampleElements = matched.slice(0, limit).map((profile) => ({
    elementId: profile.elementId,
    type: profile.elementType,
    term: profile.raw?.term || profile.raw?.name || profile.raw?.matchValue || null,
    dimension: profile.dimension,
    level: profile.level,
    tagIds: profile.tags || [],
    groupIds: profile.groups || [],
  }));
  const payload = { coveredCount: matched.length, sampleElements };
  coverageCache.set(key, payload);
  return { ok: true, ...payload, bundleId: active.id, bundleVersion: active.version, cached: false };
}

export default getRuleCoverage;
