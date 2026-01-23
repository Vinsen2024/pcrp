import { prisma } from "./prisma.js";

export async function recordUsage({ req, serviceName, units = 1, mode = "default" }) {
  const tenantId = req.user?.tenantId;
  const tenantCode = req.user?.tenantCode;
  const userId = Number.isFinite(Number(req.user?.id)) ? Number(req.user.id) : null;
  const normalizedUnits = Number.isFinite(Number(units)) ? Number(units) : 1;

  if (!tenantCode) {
    throw new Error("tenantCode required for metering");
  }

  const usage = await prisma.$transaction(async (tx) => {
    if (tenantId) {
      const entitlement = await tx.tenantEntitlement.findUnique({
        where: { tenantId_feature: { tenantId, feature: String(serviceName) } },
      });
      if (entitlement) {
        await tx.tenantEntitlement.update({
          where: { id: entitlement.id },
          data: { usedCount: { increment: normalizedUnits } },
        });
      }
    }

    return tx.usageLog.create({
      data: {
        tenantId: tenantCode,
        userId,
        serviceName: String(serviceName),
        units: normalizedUnits,
        mode: String(mode || "default"),
      },
    });
  });

  return usage.id;
}
