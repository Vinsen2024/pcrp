export const PENDING_ELEMENT_TYPES = ["TERM", "COOCCURRENCE", "ENTITY", "THEME"];

export function normalizeLevel(level) {
  const raw = String(level || "").toUpperCase();
  if (["HIGH", "MEDIUM", "LOW"].includes(raw)) return raw;
  return "MEDIUM";
}

export function normalizeSlop(slop) {
  const parsed = Number.parseInt(String(slop ?? ""), 10);
  if (!Number.isFinite(parsed) || parsed < 0) return 60;
  return parsed;
}

export function normalizeEntityType(type) {
  const raw = String(type || "").trim().toUpperCase();
  if (raw === "CONTRIBUTOR" || raw === "PUBLISHER") return raw;
  return "CONTRIBUTOR";
}

export function parseTextList(input) {
  if (input == null) return [];
  const list = Array.isArray(input) ? input : String(input).split(/[\n,]+/);
  return list.map((item) => String(item || "").trim()).filter(Boolean);
}

export function normalizePendingPayload({ elementType, elementPayload }) {
  const type = String(elementType || "").toUpperCase();
  if (!PENDING_ELEMENT_TYPES.includes(type)) {
    const error = new Error("invalid elementType");
    error.status = 400;
    throw error;
  }
  const payload = elementPayload || {};
  if (type === "TERM") {
    const term = String(payload.term || "").trim();
    const dimension = String(payload.dimension || "").trim();
    if (!term || !dimension) {
      const error = new Error("term/dimension are required");
      error.status = 400;
      throw error;
    }
    return {
      elementType: type,
      payload: {
        term,
        language: String(payload.language || "ZH").trim() || "ZH",
        dimension,
        reasonCode: payload.reasonCode == null ? null : String(payload.reasonCode),
        level: normalizeLevel(payload.level),
        enabled: payload.enabled !== false,
      },
    };
  }
  if (type === "COOCCURRENCE") {
    const anchor = String(payload.anchor || "").trim();
    const companions = parseTextList(payload.companions);
    if (!anchor || companions.length === 0) {
      const error = new Error("anchor/companions are required");
      error.status = 400;
      throw error;
    }
    return {
      elementType: type,
      payload: {
        anchor,
        companions,
        slop: normalizeSlop(payload.slop),
        level: normalizeLevel(payload.level),
        enabled: payload.enabled !== false,
      },
    };
  }
  if (type === "ENTITY") {
    const name = String(payload.name || "").trim();
    const dimension = String(payload.dimension || "").trim();
    if (!name || !dimension) {
      const error = new Error("name/dimension are required");
      error.status = 400;
      throw error;
    }
    return {
      elementType: type,
      payload: {
        name,
        type: normalizeEntityType(payload.type),
        aliases: parseTextList(payload.aliases),
        dimension,
        reasonCode: payload.reasonCode == null ? null : String(payload.reasonCode),
        level: normalizeLevel(payload.level),
        enabled: payload.enabled !== false,
      },
    };
  }
  const code = String(payload.code || "").trim();
  const name = String(payload.name || "").trim();
  const dimension = String(payload.dimension || "").trim();
  if (!code || !name || !dimension) {
    const error = new Error("code/name/dimension are required");
    error.status = 400;
    throw error;
  }
  return {
    elementType: type,
    payload: {
      code,
      name,
      description: payload.description == null ? null : String(payload.description),
      dimension,
      reasonCode: payload.reasonCode == null ? null : String(payload.reasonCode),
      level: normalizeLevel(payload.level),
      enabled: payload.enabled !== false,
    },
  };
}

export function normalizeBinding(binding) {
  const raw = binding || {};
  const field = String(raw.field || "").trim();
  const selectionText = String(raw.selectionText || "").trim();
  const context = raw.context && typeof raw.context === "object" ? raw.context : null;
  if (!raw.taskId || !raw.bookId || !raw.riskFactId || !field || !selectionText || !context) {
    const error = new Error("binding taskId/bookId/riskFactId/field/selectionText/context are required");
    error.status = 400;
    throw error;
  }
  return {
    taskId: raw.taskId,
    bookId: raw.bookId,
    riskFactId: raw.riskFactId,
    field,
    selectionText,
    context,
  };
}
