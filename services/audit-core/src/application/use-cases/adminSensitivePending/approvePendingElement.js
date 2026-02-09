import { normalizePendingPayload } from "./pendingUtils.js";

function parseJsonArray(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_error) {
    return [];
  }
}

function canonicalTermKey(item) {
  return String(item?.term || "").trim().toLowerCase();
}

function canonicalCooccurrenceKeys(rule) {
  const anchor = String(rule?.anchor || "").trim().toLowerCase();
  const slop = Number.isFinite(Number(rule?.slop)) ? Number(rule.slop) : 60;
  const companions = Array.isArray(rule?.companions) ? rule.companions : [];
  return companions
    .map((companion) => String(companion || "").trim().toLowerCase())
    .filter(Boolean)
    .map((companion) => `${anchor}::${companion}::${slop}`);
}

function canonicalEntityKeys(entity) {
  const type = String(entity?.type || "").trim().toLowerCase();
  const name = String(entity?.name || "").trim().toLowerCase();
  if (!type || !name) return [];
  const aliases = Array.isArray(entity?.aliases) ? entity.aliases : [];
  const aliasKeys = aliases
    .map((alias) => String(alias || "").trim().toLowerCase())
    .filter(Boolean)
    .map((alias) => `${type}::alias::${alias}`);
  return [`${type}::${name}`, ...aliasKeys];
}

function canonicalThemeKeys(theme) {
  const code = String(theme?.code || "").trim().toLowerCase();
  const name = String(theme?.name || "").trim().toLowerCase();
  const keys = [];
  if (code) keys.push(`code::${code}`);
  if (name) keys.push(`name::${name}`);
  return keys;
}

async function buildExistingKeys({ prisma, tenantId, elementType }) {
  if (elementType === "TERM") {
    const rows = await prisma.sensitiveLibraryTerm.findMany({ where: { tenantId: Number(tenantId) } });
    return new Set(rows.map((row) => canonicalTermKey(row)).filter(Boolean));
  }
  if (elementType === "COOCCURRENCE") {
    const rows = await prisma.sensitiveLibraryCooccurrence.findMany({ where: { tenantId: Number(tenantId) } });
    const keys = rows.flatMap((row) =>
      canonicalCooccurrenceKeys({
        anchor: row.anchor,
        companions: parseJsonArray(row.companionsJson),
        slop: row.slop,
      })
    );
    return new Set(keys);
  }
  if (elementType === "ENTITY") {
    const rows = await prisma.sensitiveEntity.findMany({ where: { tenantId: Number(tenantId) } });
    const keys = rows.flatMap((row) =>
      canonicalEntityKeys({
        type: row.type,
        name: row.name,
        aliases: parseJsonArray(row.aliasesJson),
      })
    );
    return new Set(keys);
  }
  const rows = await prisma.sensitiveTheme.findMany({ where: { tenantId: Number(tenantId) } });
  const keys = rows.flatMap((row) =>
    canonicalThemeKeys({
      code: row.code,
      name: row.name,
    })
  );
  return new Set(keys);
}

function buildIncomingKeys({ elementType, payload }) {
  if (elementType === "TERM") return [canonicalTermKey(payload)];
  if (elementType === "COOCCURRENCE") return canonicalCooccurrenceKeys(payload);
  if (elementType === "ENTITY") return canonicalEntityKeys(payload);
  return canonicalThemeKeys(payload);
}

export async function approvePendingElement({ deps, actor, id }) {
  const tenantId = actor?.tenantId;
  if (!tenantId) {
    const error = new Error("tenantId is required");
    error.status = 400;
    throw error;
  }
  const pending = await deps.sensitivePendingRepo.findById({ tenantId, id });
  if (!pending) {
    const error = new Error("pending item not found");
    error.status = 404;
    throw error;
  }
  if (pending.status !== "PENDING") {
    const error = new Error("pending item already processed");
    error.status = 409;
    throw error;
  }
  const normalized = normalizePendingPayload({
    elementType: pending.elementType,
    elementPayload: pending.payload,
  });
  const existingKeys = await buildExistingKeys({
    prisma: deps.prisma,
    tenantId,
    elementType: normalized.elementType,
  });
  const incomingKeys = buildIncomingKeys({ elementType: normalized.elementType, payload: normalized.payload });
  const isDuplicate = incomingKeys.some((key) => key && existingKeys.has(key));
  let reviewNote = null;
  if (isDuplicate) {
    reviewNote = "已存在，跳过创建";
  } else if (normalized.elementType === "TERM") {
    await deps.sensitiveLibraryRepo.createTerm({
      tenantId,
      data: normalized.payload,
    });
  } else if (normalized.elementType === "COOCCURRENCE") {
    await deps.sensitiveLibraryRepo.createCooccurrence({
      tenantId,
      data: normalized.payload,
    });
  } else if (normalized.elementType === "ENTITY") {
    await deps.sensitiveEntityRepo.createEntity({
      tenantId,
      createdBy: actor?.id,
      data: normalized.payload,
    });
  } else if (normalized.elementType === "THEME") {
    await deps.sensitiveThemeRepo.createTheme({
      tenantId,
      createdBy: actor?.id,
      data: normalized.payload,
    });
  }
  await deps.sensitivePendingRepo.updateStatus({
    tenantId,
    id,
    status: "APPROVED",
    reviewedBy: actor?.id,
    reviewNote,
  });
  return { ok: true, reviewNote };
}

export default approvePendingElement;
