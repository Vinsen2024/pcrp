const ROLE_VALUES = new Set(["METADATA", "CONTENT", "EVIDENCE"]);
const TYPE_VALUES = new Set(["COVER", "ILLUSTRATION", "TOC", "COPYRIGHT", "OTHER"]);
const SOURCE_VALUES = new Set(["UPLOAD", "QR_UPLOAD", "IMPORT"]);
const ANNOTATION_KIND_VALUES = new Set(["BOX", "POLYGON"]);
const RECOGNITION_PROVIDER_VALUES = new Set(["OCR", "VISION"]);
const RISK_LEVEL_VALUES = new Set(["HIGH", "MEDIUM", "LOW"]);

export function buildError(code, message, details = {}, status = 400) {
  return {
    status,
    body: {
      error: {
        code,
        message,
        details,
      },
    },
  };
}

export function parseTaskId(rawTaskId) {
  if (rawTaskId == null || rawTaskId === "") return null;
  const parsed = Number.parseInt(String(rawTaskId), 10);
  return Number.isFinite(parsed) ? parsed : NaN;
}

export function readTaskIdFromRequest(req) {
  const headerTaskId = req.headers?.["x-task-id"];
  const queryTaskId = req.query?.taskId;
  const bodyTaskId = req.body?.taskId;
  const rawTaskId = headerTaskId ?? queryTaskId ?? bodyTaskId ?? null;
  return parseTaskId(rawTaskId);
}

export function ensureAssetTaskMatch(asset, requestedTaskId) {
  if (requestedTaskId == null) return null;
  if (!Number.isFinite(requestedTaskId)) {
    return buildError("TASK_ID_INVALID", "taskId must be a number");
  }
  const assetTaskId = asset?.taskId == null ? null : Number(asset.taskId);
  if (assetTaskId !== requestedTaskId) {
    return buildError(
      "ASSET_TASK_MISMATCH",
      "asset does not belong to the requested task",
      { requestedTaskId, assetTaskId },
      403
    );
  }
  return null;
}

export async function validateTaskContext({ taskRepo, taskId, bookId, tenantId }) {
  if (taskId == null) return { task: null };
  if (!Number.isFinite(taskId)) {
    return { error: buildError("TASK_ID_INVALID", "taskId must be a number") };
  }
  const task = await taskRepo.findTaskById({ id: taskId });
  if (!task) {
    return { error: buildError("TASK_NOT_FOUND", "task not found", { taskId }, 404) };
  }
  if (String(task.isbn) !== String(bookId)) {
    return {
      error: buildError(
        "TASK_BOOK_MISMATCH",
        "task does not belong to the requested book",
        { taskId, taskBookId: task.isbn, bookId },
        400
      ),
    };
  }
  return { task };
}

export function normalizeEnum(value, allowed, { field, defaultValue } = {}) {
  const raw = value == null || value === "" ? defaultValue : String(value);
  if (raw == null) return { value: null };
  const upper = raw.toUpperCase();
  if (!allowed.has(upper)) {
    return {
      error: buildError("ENUM_INVALID", `${field} is invalid`, {
        field,
        value,
        allowed: Array.from(allowed),
      }),
    };
  }
  return { value: upper };
}

export function parseOptionalInt(value) {
  if (value == null || value === "") return null;
  const parsed = Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) ? parsed : NaN;
}

export function parseJsonField(value, { field, required = false } = {}) {
  if (value == null || value === "") {
    if (required) {
      return { error: buildError("FIELD_REQUIRED", `${field} is required`, { field }) };
    }
    return { value: null, parsed: null };
  }
  if (typeof value === "object") {
    try {
      const stringified = JSON.stringify(value);
      return { value: stringified, parsed: value };
    } catch (error) {
      return {
        error: buildError("JSON_INVALID", `${field} must be valid JSON`, {
          field,
          message: error.message,
        }),
      };
    }
  }
  try {
    const parsed = JSON.parse(String(value));
    return { value: JSON.stringify(parsed), parsed };
  } catch (error) {
    return {
      error: buildError("JSON_INVALID", `${field} must be valid JSON`, {
        field,
        message: error.message,
      }),
    };
  }
}

export function ensureTenant(req) {
  const tenantId = req.user?.tenantId;
  if (tenantId == null) {
    return { error: buildError("TENANT_REQUIRED", "tenant context missing", {}, 401) };
  }
  return { tenantId };
}

export const enumValues = {
  roles: ROLE_VALUES,
  types: TYPE_VALUES,
  sources: SOURCE_VALUES,
  annotationKinds: ANNOTATION_KIND_VALUES,
  recognitionProviders: RECOGNITION_PROVIDER_VALUES,
  riskLevels: RISK_LEVEL_VALUES,
};
