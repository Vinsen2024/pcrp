import { buildError } from "./helpers.js";
import { loadAssetForTenant } from "./annotationHelpers.js";

export async function listRecognitionJobs({ deps, req }) {
  const assetId = String(req.params.assetId || "").trim();
  if (!assetId) {
    return buildError("ASSET_ID_REQUIRED", "assetId is required", { param: "assetId" });
  }

  const { asset, error } = await loadAssetForTenant({ deps, req, assetId });
  if (error) return error;

  const jobs = await deps.assetRecognitionJobRepo.findJobsByAssetId({ assetId: asset.id });

  return {
    ok: true,
    jobs,
  };
}

export default listRecognitionJobs;
