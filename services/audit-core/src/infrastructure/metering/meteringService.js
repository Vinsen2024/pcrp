import { recordUsage } from "./legacyMeteringBridge.js";

export function createMeteringService() {
  return {
    async recordUsage({ req, serviceName, mode }) {
      return recordUsage({ req, serviceName, mode });
    }
  };
}
