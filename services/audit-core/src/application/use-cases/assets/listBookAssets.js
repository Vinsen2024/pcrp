import { buildError, ensureTenant, enumValues, normalizeEnum, parseTaskId, validateTaskContext } from "./helpers.js";

function parseFilterEnum(rawValue, allowed, field) {
  if (rawValue == null || rawValue === "") return { value: null };
  return normalizeEnum(rawValue, allowed, { field });
}

function parseAssetPayload(asset, { annotations, latestJob }) {
  return {
    id: asset.id,
    role: asset.role,
    type: asset.type,
    source: asset.source,
    url: asset.url,
    storageKey: asset.storageKey ?? null,
    width: asset.width ?? null,
    height: asset.height ?? null,
    status: asset.status,
    taskId: asset.taskId ?? null,
    bookVersion: asset.bookVersion ?? null,
    createdBy: asset.createdBy ?? null,
    createdAt: asset.createdAt,
    annotations,
    recognition: {
      latestJob: latestJob
        ? {
            id: latestJob.id,
            provider: latestJob.provider,
            status: latestJob.status,
            updatedAt: latestJob.updatedAt,
          }
        : undefined,
    },
  };
}

export async function listBookAssets({ deps, req }) {
  const { tenantId, error: tenantError } = ensureTenant(req);
  if (tenantError) return tenantError;

  const bookId = String(req.params.bookId || "").trim();
  if (!bookId) {
    return buildError("BOOK_ID_REQUIRED", "bookId is required", { param: "bookId" });
  }

  const taskId = parseTaskId(req.query.taskId);
  const { error: taskError } = await validateTaskContext({
    taskRepo: deps.taskRepo,
    taskId,
    bookId,
    tenantId,
  });
  if (taskError) return taskError;

  const roleFilter = parseFilterEnum(req.query.role, enumValues.roles, "role");
  if (roleFilter.error) return roleFilter.error;
  const typeFilter = parseFilterEnum(req.query.type, enumValues.types, "type");
  if (typeFilter.error) return typeFilter.error;

  const assets = await deps.assetRepo.findAssets({
    tenantId,
    bookId,
    taskId: taskId ?? null,
    role: roleFilter.value,
    type: typeFilter.value,
  });

  const assetsWithDetails = [];
  for (let index = 0; index < assets.length; index += 1) {
    const asset = assets[index];
    const [annotations, latestJob] = await Promise.all([
      deps.assetAnnotationRepo.findAnnotationsByAssetId({ assetId: asset.id }),
      deps.assetRecognitionJobRepo.findLatestJobByAssetId({ assetId: asset.id }),
    ]);
    assetsWithDetails.push(parseAssetPayload(asset, { annotations, latestJob }));
  }

  return {
    ok: true,
    assets: assetsWithDetails,
  };
}

export default listBookAssets;
