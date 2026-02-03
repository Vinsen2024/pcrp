import { loadAssetForTenant } from "./annotationHelpers.js";
import { buildError, ensureAssetTaskMatch, readTaskIdFromRequest } from "./helpers.js";

export async function deleteBookAsset({ deps, req }) {
  const assetId = String(req.params.assetId || "").trim();
  if (!assetId) {
    return buildError("ASSET_ID_REQUIRED", "assetId is required", { param: "assetId" });
  }

  const { asset, error } = await loadAssetForTenant({ deps, req, assetId });
  if (error) return error;

  const requestedTaskId = readTaskIdFromRequest(req);
  const taskError = ensureAssetTaskMatch(asset, requestedTaskId);
  if (taskError) return taskError;

  if (asset.status === "DELETED") {
    return { ok: true, asset };
  }

  const deleted = await deps.assetRepo.softDeleteAsset({ id: assetId });
  return { ok: true, asset: deleted };
}

export default deleteBookAsset;
