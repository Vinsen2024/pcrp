import { buildError, enumValues, normalizeEnum } from "./helpers.js";
import { loadAssetForTenant, parseBboxField } from "./annotationHelpers.js";

function ensureAnnotationForAsset(annotation, { assetId, tenantId, annotationId }) {
  if (!annotation || annotation.assetId !== assetId || annotation.tenantId !== tenantId) {
    return buildError("ANNOTATION_NOT_FOUND", "annotation not found", { annotationId }, 404);
  }
  return null;
}

export async function updateAssetAnnotation({ deps, req }) {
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
  const annotationError = ensureAnnotationForAsset(annotation, {
    assetId: asset.id,
    tenantId,
    annotationId,
  });
  if (annotationError) return annotationError;

  const body = req.body || {};
  const updates = {};

  if (body.kind != null) {
    const kind = normalizeEnum(body.kind, enumValues.annotationKinds, { field: "kind" });
    if (kind.error) return kind.error;
    if (kind.value !== "BOX") {
      return buildError("ANNOTATION_KIND_UNSUPPORTED", "only BOX is supported in phase 1", {
        kind: kind.value,
      });
    }
    updates.kind = kind.value;
  }

  if (body.bbox != null) {
    const bbox = parseBboxField(body.bbox);
    if (bbox.error) return bbox.error;
    updates.bbox = bbox.value;
  }

  if (body.label !== undefined) {
    updates.label = body.label == null || body.label === "" ? null : String(body.label);
  }

  if (body.note !== undefined) {
    updates.note = body.note == null || body.note === "" ? null : String(body.note);
  }

  if (Object.keys(updates).length === 0) {
    return buildError("NO_UPDATES", "no updates provided", { annotationId });
  }

  const updated = await deps.assetAnnotationRepo.updateAnnotation({
    id: annotationId,
    data: updates,
  });

  return {
    ok: true,
    annotation: updated,
  };
}

export default updateAssetAnnotation;
