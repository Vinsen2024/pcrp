import {
  buildError,
  ensureTenant,
  enumValues,
  normalizeEnum,
  parseOptionalInt,
  parseTaskId,
  validateTaskContext,
} from "./helpers.js";

function parseDimension(value, field) {
  const parsed = parseOptionalInt(value);
  if (Number.isNaN(parsed)) {
    return { error: buildError("DIMENSION_INVALID", `${field} must be a number`, { field, value }) };
  }
  if (parsed != null && parsed < 0) {
    return { error: buildError("DIMENSION_INVALID", `${field} must be >= 0`, { field, value }) };
  }
  return { value: parsed };
}

function parseBookVersion(value) {
  if (value == null || value === "") return null;
  return String(value);
}

function ensureUrl({ url, storageKey }) {
  const urlValue = url == null || url === "" ? null : String(url);
  const storageKeyValue = storageKey == null || storageKey === "" ? null : String(storageKey);
  if (!urlValue && !storageKeyValue) {
    return {
      error: buildError("ASSET_URL_REQUIRED", "url or storageKey is required", {
        fields: ["url", "storageKey"],
      }),
    };
  }
  return {
    url: urlValue || storageKeyValue,
    storageKey: storageKeyValue,
  };
}

export async function createBookAsset({ deps, req }) {
  const { tenantId, error: tenantError } = ensureTenant(req);
  if (tenantError) return tenantError;

  const bookId = String(req.params.bookId || "").trim();
  if (!bookId) {
    return buildError("BOOK_ID_REQUIRED", "bookId is required", { param: "bookId" });
  }

  const body = req.body || {};

  const role = normalizeEnum(body.role, enumValues.roles, { field: "role" });
  if (role.error) return role.error;
  const type = normalizeEnum(body.type, enumValues.types, { field: "type" });
  if (type.error) return type.error;
  const source = normalizeEnum(body.source, enumValues.sources, {
    field: "source",
    defaultValue: "UPLOAD",
  });
  if (source.error) return source.error;

  const taskId = parseTaskId(body.taskId);
  const { error: taskError } = await validateTaskContext({
    taskRepo: deps.taskRepo,
    taskId,
    bookId,
    tenantId,
  });
  if (taskError) return taskError;

  const width = parseDimension(body.width, "width");
  if (width.error) return width.error;
  const height = parseDimension(body.height, "height");
  if (height.error) return height.error;

  const urlInfo = ensureUrl({ url: body.url, storageKey: body.storageKey });
  if (urlInfo.error) return urlInfo.error;

  const bookVersion = parseBookVersion(body.bookVersion);

  const assetData = {
    tenantId,
    bookId,
    bookVersion,
    taskId: taskId ?? null,
    role: role.value,
    type: type.value,
    source: source.value,
    url: urlInfo.url,
    storageKey: urlInfo.storageKey,
    width: width.value,
    height: height.value,
    status: "ACTIVE",
    createdBy: req.user?.id ?? null,
  };

  const asset = await deps.prisma.$transaction(async (tx) => {
    if (role.value === "METADATA" && type.value === "COVER") {
      const where = {
        tenantId,
        bookId,
        role: "METADATA",
        type: "COVER",
        status: "ACTIVE",
        bookVersion: bookVersion ?? null,
      };
      await tx.bookAsset.updateMany({ where, data: { status: "DELETED" } });
    }
    return tx.bookAsset.create({ data: assetData });
  });

  return {
    ok: true,
    asset,
  };
}

export default createBookAsset;
