import { buildError, ensureAssetTaskMatch, enumValues, normalizeEnum, readTaskIdFromRequest } from "./helpers.js";
import { loadAssetForTenant } from "./annotationHelpers.js";

export async function createRecognitionJob({ deps, req }) {
  const assetId = String(req.params.assetId || "").trim();
  if (!assetId) {
    return buildError("ASSET_ID_REQUIRED", "assetId is required", { param: "assetId" });
  }

  const { tenantId, asset, error } = await loadAssetForTenant({ deps, req, assetId });
  if (error) return error;

  const requestedTaskId = readTaskIdFromRequest(req);
  const taskMatchError = ensureAssetTaskMatch(asset, requestedTaskId);
  if (taskMatchError) return taskMatchError;

  const provider = normalizeEnum(req.body?.provider, enumValues.recognitionProviders, {
    field: "provider",
  });
  if (provider.error) return provider.error;

  const job = await deps.assetRecognitionJobRepo.createJob({
    data: {
      assetId: asset.id,
      tenantId,
      provider: provider.value,
      status: "PENDING",
      errorMessage: null,
      resultJson: null,
    },
  });

  return {
    ok: true,
    job,
  };
}

export default createRecognitionJob;
