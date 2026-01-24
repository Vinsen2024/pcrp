import { buildError, ensureTenant, parseJsonField } from "./helpers.js";

export async function loadAssetForTenant({ deps, req, assetId }) {
  const { tenantId, error: tenantError } = ensureTenant(req);
  if (tenantError) return { error: tenantError };
  const asset = await deps.assetRepo.findAssetById({ id: assetId });
  if (!asset || asset.tenantId !== tenantId) {
    return {
      error: buildError("ASSET_NOT_FOUND", "asset not found", { assetId }, 404),
    };
  }
  return { tenantId, asset };
}

function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

export function validateNormalizedBbox(bbox) {
  const requiredKeys = ["x", "y", "w", "h"];
  for (let index = 0; index < requiredKeys.length; index += 1) {
    const key = requiredKeys[index];
    if (!isFiniteNumber(bbox?.[key])) {
      return buildError("BBOX_INVALID", "bbox must include numeric x/y/w/h", {
        bbox,
        missing: key,
      });
    }
    if (bbox[key] < 0 || bbox[key] > 1) {
      return buildError("BBOX_OUT_OF_RANGE", "bbox values must be normalized to [0,1]", {
        bbox,
        field: key,
        value: bbox[key],
      });
    }
  }
  if (bbox.w <= 0 || bbox.h <= 0) {
    return buildError("BBOX_INVALID", "bbox width/height must be > 0", { bbox });
  }
  return null;
}

export function parseBboxField(rawBbox) {
  const parsed = parseJsonField(rawBbox, { field: "bbox", required: true });
  if (parsed.error) return parsed;
  const bboxError = validateNormalizedBbox(parsed.parsed);
  if (bboxError) return { error: bboxError };
  return parsed;
}

export default {
  loadAssetForTenant,
  parseBboxField,
};
