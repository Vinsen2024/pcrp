import { ensureConfig } from "./helpers.js";

export async function getMachineReviewConfig({ deps }) {
  const config = await ensureConfig(deps);
  return config;
}
