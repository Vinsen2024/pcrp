function collapseWhitespace(input) {
  return input.replace(/\s+/g, " ");
}

export function standardizeText(value, options = {}) {
  const { lowercase = false } = options;
  const stringified = String(value ?? "");
  const trimmed = stringified.trim();
  const collapsed = collapseWhitespace(trimmed);
  // TODO: optional NFKC / full-width-half-width / locale conversion switches if needed.
  return lowercase ? collapsed.toLowerCase() : collapsed;
}

export function standardizeSegments(segments, options = {}) {
  if (!Array.isArray(segments)) return [];
  return segments.map((segment) => {
    const next = { ...(segment || {}) };
    next.source = standardizeText(segment?.source || "TEXT", { lowercase: false }).toUpperCase() || "TEXT";
    next.field = segment?.field == null ? null : standardizeText(segment.field, { lowercase: false });
    next.text = standardizeText(segment?.text || "", { lowercase: false });
    next.chapter = segment?.chapter == null ? null : standardizeText(segment.chapter, options);
    next.page = segment?.page == null ? null : standardizeText(segment.page, options);
    next.paragraph = segment?.paragraph == null ? null : standardizeText(segment.paragraph, options);
    return next;
  });
}

export default {
  standardizeText,
  standardizeSegments,
};
