import { ensureConfig } from "./helpers.js";

export async function updateMachineReviewConfig({ prisma, req }) {
  const config = await ensureConfig(prisma);
  const { enabled, autoRun, quota } = req.body || {};
  const updated = await prisma.machineReviewConfig.update({
    where: { id: config.id },
    data: {
      enabled: typeof enabled === "boolean" ? enabled : config.enabled,
      autoRun: typeof autoRun === "boolean" ? autoRun : config.autoRun,
      quota: Number.isFinite(Number(quota)) ? Number(quota) : config.quota,
    },
  });
  return updated;
}
