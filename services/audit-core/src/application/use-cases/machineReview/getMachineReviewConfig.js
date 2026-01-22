import { ensureConfig } from "./helpers.js";

export async function getMachineReviewConfig({ prisma }) {
  const config = await ensureConfig(prisma);
  return config;
}
