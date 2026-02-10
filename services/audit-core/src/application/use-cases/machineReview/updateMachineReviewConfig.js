import { ensureConfig } from "./helpers.js";

export async function updateMachineReviewConfig({ deps, req }) {
  const { machineReviewConfigRepo } = deps;
  const config = await ensureConfig(deps);
  const { enabled, autoRun, quota, textStandardizeEnableNFKC, textStandardizeEnableHansConversion, textStandardizeEnablePunctGapFold } = req.body || {};
  const updated = await machineReviewConfigRepo.updateById({
    id: config.id,
    data: {
      enabled: typeof enabled === "boolean" ? enabled : config.enabled,
      autoRun: typeof autoRun === "boolean" ? autoRun : config.autoRun,
      quota: Number.isFinite(Number(quota)) ? Number(quota) : config.quota,
      textStandardizeEnableNFKC:
        typeof textStandardizeEnableNFKC === "boolean"
          ? textStandardizeEnableNFKC
          : config.textStandardizeEnableNFKC,
      textStandardizeEnableHansConversion:
        typeof textStandardizeEnableHansConversion === "boolean"
          ? textStandardizeEnableHansConversion
          : config.textStandardizeEnableHansConversion,
      textStandardizeEnablePunctGapFold:
        typeof textStandardizeEnablePunctGapFold === "boolean"
          ? textStandardizeEnablePunctGapFold
          : config.textStandardizeEnablePunctGapFold,
    },
  });
  return updated;
}
