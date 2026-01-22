import { ensureConfig } from "./helpers.js";

export async function updateMachineReviewConfig({ deps, req }) {
  const { machineReviewConfigRepo } = deps;
  const config = await ensureConfig(deps);
  const { enabled, autoRun, quota } = req.body || {};
  const updated = await machineReviewConfigRepo.updateById({
    id: config.id,
    data: {
      enabled: typeof enabled === "boolean" ? enabled : config.enabled,
      autoRun: typeof autoRun === "boolean" ? autoRun : config.autoRun,
      quota: Number.isFinite(Number(quota)) ? Number(quota) : config.quota,
    },
  });
  return updated;
}
