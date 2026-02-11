function cleanText(value) {
  if (value == null) return null;
  const text = String(value).trim();
  return text ? text : null;
}

function toElementId(kind, idCandidate) {
  const id = cleanText(idCandidate);
  if (!id) return null;
  const upperKind = cleanText(kind)?.toUpperCase();
  if (!upperKind) return id;
  if (id.includes(":")) return id;
  return `${upperKind}:${id}`;
}

export function toElementRefFromHitTerm({
  elementKind,
  elementId,
  canonical,
  language,
  fallbackId,
}) {
  const nextCanonical = cleanText(canonical);
  if (!nextCanonical) return null;

  const resolvedKind = cleanText(elementKind)?.toUpperCase() || null;
  const resolvedElementId = toElementId(resolvedKind, elementId) || toElementId(resolvedKind, fallbackId) || null;
  const resolvedLanguage = cleanText(language);

  return {
    elementId: resolvedElementId,
    canonical: nextCanonical,
    ...(resolvedLanguage ? { language: resolvedLanguage } : {}),
  };
}

export function normalizeLegacyElementRefs(elements, kind = null) {
  if (!Array.isArray(elements)) return [];
  return elements
    .map((item) => {
      if (item && typeof item === "object" && !Array.isArray(item)) {
        const canonical = cleanText(item.canonical || item.term || item.name || item.code);
        if (!canonical) return null;
        return {
          elementId: cleanText(item.elementId) || null,
          canonical,
          ...(cleanText(item.language) ? { language: cleanText(item.language) } : {}),
        };
      }
      const canonical = cleanText(item);
      if (!canonical) return null;
      return toElementRefFromHitTerm({ elementKind: kind, canonical });
    })
    .filter(Boolean);
}

export default toElementRefFromHitTerm;
