const ZERO_WIDTH_RE = /[\uFEFF\u200B\u200C\u200D\u2060\u180E]/g;
const CONTROL_RE = /[\u0000-\u0008\u000B-\u000C\u000E-\u001F\u007F]/g;
const PUNCT_GAP_FOLD_RE = /[\s_\-·•/\|:;，。！？、()\[\]{}<>《》“”‘’~`!@#$%^&*+=]+/g;

function collapseWhitespace(input) {
  return input.replace(/\s+/g, " ");
}

function convertToHans(input) {
  // TODO(text): wire a real Traditional->Simplified conversion library when available.
  return input;
}

export function standardizeText(value, options = {}) {
  const {
    enableNFKC = false,
    enableHans = false,
    enablePunctGapFold = false,
    lowercase = false,
  } = options;
  let text = String(value ?? "");

  text = text.replace(ZERO_WIDTH_RE, "");
  text = text.replace(CONTROL_RE, "");
  text = text.replace(/\r\n?/g, "\n");

  if (enableNFKC && typeof text.normalize === "function") {
    text = text.normalize("NFKC");
  }

  if (enableHans) {
    text = convertToHans(text);
  }

  if (enablePunctGapFold) {
    text = text.replace(PUNCT_GAP_FOLD_RE, "");
  }

  const trimmed = text.trim();
  const collapsed = collapseWhitespace(trimmed);
  return lowercase ? collapsed.toLowerCase() : collapsed;
}

export function standardizeSegments(segments, options = {}) {
  if (!Array.isArray(segments)) return [];
  return segments.map((segment) => {
    const next = { ...(segment || {}) };
    next.source = standardizeText(segment?.source || "TEXT").toUpperCase() || "TEXT";
    next.field = segment?.field == null ? null : standardizeText(segment.field, options);
    next.text = standardizeText(segment?.text || "", options);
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
