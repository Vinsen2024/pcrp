import { prisma } from "../../../server/src/services/prisma.js";

const parseEnabled = () => {
  const raw = process.env.EXTENSIONS_ENABLED;
  if (!raw) return null;
  return new Set(
    raw
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean)
      .map((v) => v.toUpperCase())
  );
};

export const isFeatureEnabled = (feature) => {
  const enabled = parseEnabled();
  if (!enabled) return true;
  return enabled.has(String(feature).toUpperCase());
};

export const requireFeature = (feature) => (req, res, next) => {
  if (!isFeatureEnabled(feature)) {
    return res.status(403).json({
      message: `Feature ${feature} is disabled`,
      feature: String(feature),
    });
  }
  return next();
};

export const requireEntitlement = (feature) => async (req, res, next) => {
  if (!isFeatureEnabled(feature)) {
    return res.status(403).json({
      message: `Feature ${feature} is disabled`,
      feature: String(feature),
    });
  }

  const tenantId = req.user?.tenantId;
  if (!tenantId) {
    return res.status(401).json({ error: "tenant required", feature: String(feature) });
  }

  const entitlement = await prisma.tenantEntitlement.findUnique({
    where: { tenantId_feature: { tenantId, feature: String(feature) } },
  });

  if (!entitlement || entitlement.enabled === false) {
    return res.status(403).json({ error: "feature disabled", feature: String(feature) });
  }

  if (entitlement.quota > 0 && entitlement.usedCount >= entitlement.quota) {
    return res.status(403).json({
      error: "quota exceeded",
      feature: String(feature),
      quota: entitlement.quota,
      usedCount: entitlement.usedCount,
    });
  }

  return next();
};
