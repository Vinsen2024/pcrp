import { buildError, ensureAssetTaskMatch, enumValues, normalizeEnum, readTaskIdFromRequest } from "./helpers.js";
import { loadAssetForTenant, parseBboxField } from "./annotationHelpers.js";

export async function createAssetAnnotation({ deps, req }) {
  const assetId = String(req.params.assetId || "").trim();
  if (!assetId) {
    return buildError("ASSET_ID_REQUIRED", "assetId is required", { param: "assetId" });
  }

  const { tenantId, asset, error } = await loadAssetForTenant({ deps, req, assetId });
  if (error) return error;

  const requestedTaskId = readTaskIdFromRequest(req);
  const taskMatchError = ensureAssetTaskMatch(asset, requestedTaskId);
  if (taskMatchError) return taskMatchError;

  const body = req.body || {};

  const kind = normalizeEnum(body.kind, enumValues.annotationKinds, {
    field: "kind",
    defaultValue: "BOX",
  });
  if (kind.error) return kind.error;
  if (kind.value !== "BOX") {
    return buildError("ANNOTATION_KIND_UNSUPPORTED", "only BOX is supported in phase 1", {
      kind: kind.value,
    });
  }

  const bbox = parseBboxField(body.bbox);
  if (bbox.error) return bbox.error;

  const annotation = await deps.assetAnnotationRepo.createAnnotation({
    data: {
      assetId: asset.id,
      tenantId,
      kind: kind.value,
      label: body.label == null || body.label === "" ? null : String(body.label),
      bbox: bbox.value,
      note: body.note == null || body.note === "" ? null : String(body.note),
      createdBy: req.user?.id ?? null,
    },
  });

  return {
    ok: true,
    annotation,
  };
}

export default createAssetAnnotation;
