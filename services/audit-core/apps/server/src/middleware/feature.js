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
