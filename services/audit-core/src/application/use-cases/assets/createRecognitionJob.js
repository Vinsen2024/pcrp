import { buildError, enumValues, normalizeEnum } from "./helpers.js";
import { loadAssetForTenant } from "./annotationHelpers.js";

export async function createRecognitionJob({ deps, req }) {
  const assetId = String(req.params.assetId || "").trim();
  if (!assetId) {
    return buildError("ASSET_ID_REQUIRED", "assetId is required", { param: "assetId" });
  }

  const { tenantId, asset, error } = await loadAssetForTenant({ deps, req, assetId });
  if (error) return error;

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
