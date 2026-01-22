import { recordUsage } from "../../../server/src/services/metering.js";

export function createMeteringService() {
  return {
    async recordUsage({ req, serviceName, mode }) {
      return recordUsage({ req, serviceName, mode });
    }
  };
}
