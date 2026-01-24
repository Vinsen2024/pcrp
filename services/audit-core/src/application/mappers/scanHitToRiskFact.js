const MACHINE_SOURCE = "MACHINE";
const MACHINE_STATUS = "MACHINE_DETECTED";

function normalizeField(field) {
  if (field == null || field === "") {
    return { field: "unknown", isUnknown: true };
  }
  return { field: String(field), isUnknown: false };
}

function normalizeLocation(hitLocation, normalizedField) {
  const location = {
    field: normalizedField.field,
    source: hitLocation?.source ? String(hitLocation.source) : undefined,
    chapter: hitLocation?.chapter != null ? String(hitLocation.chapter) : undefined,
    page: hitLocation?.page != null ? Number(hitLocation.page) : undefined,
    paragraph: hitLocation?.paragraph != null ? String(hitLocation.paragraph) : undefined,
  };
  if (normalizedField.isUnknown) {
    location.fieldUnknown = true;
  }
  return location;
}

export function scanHitToRiskFact({ hit, bookId, bookVersion, tenantId }) {
  const normalizedField = normalizeField(hit?.field);
  const location = normalizeLocation(hit?.location, normalizedField);

  return {
    bookId,
    bookVersion: bookVersion ?? null,
    tenantId: tenantId ?? null,
    source: MACHINE_SOURCE,
    status: MACHINE_STATUS,
    type: hit?.type ?? null,
    level: hit?.level ?? null,
    termMain: hit?.termMain ?? null,
    termCompanions: Array.isArray(hit?.termCompanions) ? hit.termCompanions : [],
    location,
    evidence: {
      span: hit?.span ?? null,
      snippet: hit?.snippet ?? null,
    },
    explain: hit?.explain ?? null,
    rawHit: hit ?? null,
  };
}

export default scanHitToRiskFact;
