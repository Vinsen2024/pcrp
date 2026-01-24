import express from "express";

const router = express.Router();

function normalizeStringArray(value) {
  if (value == null) return [];
  const list = Array.isArray(value) ? value : [value];
  const normalized = list
    .flatMap((item) => String(item || "").split(","))
    .map((item) => item.trim())
    .filter(Boolean);
  return Array.from(new Set(normalized));
}

router.get("/rules/meta", async (req, res) => {
  const deps = req.deps;
  const ruleIds = normalizeStringArray(req.query.ruleIds);
  const configVersions = normalizeStringArray(req.query.configVersions);
  const ruleType = req.query.ruleType;

  const payload = await deps.sensitiveLibraryRepo.getRulesMeta({
    ruleIds,
    configVersions,
    ruleType,
    tenantId: req.user?.tenantId ?? null,
  });
  return res.json({ ok: true, items: payload.items });
});

export default router;
