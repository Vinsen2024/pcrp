import { buildError } from "./helpers.js";
import { loadAssetForTenant } from "./annotationHelpers.js";

export async function deleteAssetAnnotation({ deps, req }) {
  const assetId = String(req.params.assetId || "").trim();
  const annotationId = String(req.params.annotationId || "").trim();
  if (!assetId || !annotationId) {
    return buildError("PARAM_REQUIRED", "assetId and annotationId are required", {
      assetId,
      annotationId,
    });
  }

  const { tenantId, asset, error } = await loadAssetForTenant({ deps, req, assetId });
  if (error) return error;

  const annotation = await deps.assetAnnotationRepo.findAnnotationById({ id: annotationId });
  if (!annotation || annotation.assetId !== asset.id || annotation.tenantId !== tenantId) {
    return buildError("ANNOTATION_NOT_FOUND", "annotation not found", { annotationId }, 404);
  }

  await deps.assetAnnotationRepo.deleteAnnotation({ id: annotationId });

  return {
    ok: true,
    deletedId: annotationId,
  };
}

export default deleteAssetAnnotation;
