import crypto from "crypto";

function canonicalize(value) {
  if (value == null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    const normalizedItems = value.map((item) => canonicalize(item));
    return normalizedItems
      .map((item) => ({ item, sortKey: JSON.stringify(item) }))
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
      .map((entry) => entry.item);
  }

  const next = {};
  Object.keys(value)
    .sort()
    .forEach((key) => {
      if (typeof value[key] === "undefined") return;
      next[key] = canonicalize(value[key]);
    });
  return next;
}

function extractSensitiveSnapshot(snapshot) {
  if (!snapshot) return null;
  return {
    configVersion: snapshot.configVersion ?? null,
    terms: Array.isArray(snapshot.terms) ? snapshot.terms : [],
    cooccurrences: Array.isArray(snapshot.cooccurrences) ? snapshot.cooccurrences : [],
    lists: snapshot?.lists ?? { groups: [], items: [] },
    entities: Array.isArray(snapshot.entities) ? snapshot.entities : [],
    themes: Array.isArray(snapshot.themes) ? snapshot.themes : [],
  };
}

function extractMatrixRules(matrixRules) {
  if (!matrixRules) return null;
  return {
    scope: matrixRules.scope ?? null,
    version: matrixRules.version ?? null,
    groups: Array.isArray(matrixRules.groups) ? matrixRules.groups : [],
  };
}

export function computeExecutionRulesetHash({ sensitiveSnapshot, matrixRules }) {
  const payload = canonicalize({
    sensitive: extractSensitiveSnapshot(sensitiveSnapshot),
    matrix: extractMatrixRules(matrixRules),
  });
  return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

// Backward-compatible alias.
export function computeRulesetHash({ sensitiveSnapshot, matrixRules }) {
  return computeExecutionRulesetHash({ sensitiveSnapshot, matrixRules });
}

export default computeExecutionRulesetHash;
