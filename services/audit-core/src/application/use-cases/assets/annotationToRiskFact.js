import { buildError, ensureAssetTaskMatch, enumValues, normalizeEnum, readTaskIdFromRequest } from "./helpers.js";
import { loadAssetForTenant } from "./annotationHelpers.js";

function parseStoredJson(value, field) {
  try {
    return JSON.parse(value);
  } catch (error) {
    throw new Error(`${field} stored JSON invalid: ${error.message}`);
  }
}

export async function annotationToRiskFact({ deps, req }) {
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

  const requestedTaskId = readTaskIdFromRequest(req);
  const taskMatchError = ensureAssetTaskMatch(asset, requestedTaskId);
  if (taskMatchError) return taskMatchError;

  const annotation = await deps.assetAnnotationRepo.findAnnotationById({ id: annotationId });
  if (!annotation || annotation.assetId !== asset.id || annotation.tenantId !== tenantId) {
    return buildError("ANNOTATION_NOT_FOUND", "annotation not found", { annotationId }, 404);
  }

  let bbox;
  try {
    bbox = parseStoredJson(annotation.bbox, "bbox");
  } catch (parseError) {
    return buildError("BBOX_INVALID", "stored bbox is invalid JSON", {
      annotationId,
      message: parseError.message,
    });
  }

  const body = req.body || {};
  const level = normalizeEnum(body.level, enumValues.riskLevels, {
    field: "level",
    defaultValue: null,
  });
  if (level.error) return level.error;

  const location = {
    source: "IMAGE",
    assetId: asset.id,
    annotationId: annotation.id,
    bbox,
  };
  const evidence = {
    url: asset.url,
    storageKey: asset.storageKey ?? null,
    role: asset.role,
    type: asset.type,
    label: annotation.label ?? null,
    note: annotation.note ?? null,
  };
  const explain = {
    upgradedFrom: "ASSET_ANNOTATION",
    upgradedAt: new Date().toISOString(),
    upgradedBy: req.user?.id ?? null,
  };
  if (body.note != null && body.note !== "") {
    explain.note = String(body.note);
  }

  const riskFact = await deps.riskFactRepo.createRiskFact({
    data: {
      tenantId,
      bookId: asset.bookId,
      bookVersion: asset.bookVersion ?? null,
      taskId: asset.taskId ?? null,
      source: "HUMAN",
      type: "IMAGE",
      level: level.value,
      termMain: annotation.label ?? null,
      termCompanions: null,
      locationJson: JSON.stringify(location),
      evidenceJson: JSON.stringify(evidence),
      explainJson: JSON.stringify(explain),
      createdBy: req.user?.id ?? null,
    },
  });

  return {
    ok: true,
    riskFact,
  };
}

export default annotationToRiskFact;
