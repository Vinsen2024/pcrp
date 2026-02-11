function normalizeListType(value) {
  const raw = String(value || "").trim().toUpperCase();
  if (raw === "BLACK" || raw === "BLACKLIST") return "BLACKLIST";
  if (raw === "WHITE" || raw === "WHITELIST") return "WHITELIST";
  return null;
}

function normalizeMatchKey(value) {
  return String(value || "").trim();
}

function isValidIsbn(value) {
  const normalized = normalizeMatchKey(value).replace(/[-\s]/g, "").toUpperCase();
  return /^\d{13}$/.test(normalized) || /^\d{9}[\dX]$/.test(normalized);
}

function opposingType(type) {
  if (type === "BLACKLIST") return "WHITELIST";
  if (type === "WHITELIST") return "BLACKLIST";
  return null;
}

function normalizeEntry(entry, source) {
  const listType = normalizeListType(entry?.listType);
  const matchKey = normalizeMatchKey(entry?.matchKey ?? entry?.matchValue);
  if (!listType || !matchKey) return null;
  return {
    source,
    listId: Number(entry?.listId ?? entry?.groupId),
    listType,
    matchKey,
  };
}

export function findCrossListConflicts({
  targetListId,
  targetListType,
  candidateMatchKeys,
  draftEntries,
  publishedEntries,
}) {
  const normalizedType = normalizeListType(targetListType);
  const opposite = opposingType(normalizedType);
  const samples = [];
  const seen = new Set();

  if (!normalizedType || !opposite) {
    return { conflicts: new Map(), conflictSamples: [] };
  }

  const candidates = Array.isArray(candidateMatchKeys) ? candidateMatchKeys : [];
  const allEntries = [];
  (Array.isArray(draftEntries) ? draftEntries : []).forEach((entry) => {
    const normalized = normalizeEntry(entry, "DRAFT");
    if (normalized) allEntries.push(normalized);
  });
  (Array.isArray(publishedEntries) ? publishedEntries : []).forEach((entry) => {
    const normalized = normalizeEntry(entry, "PUBLISHED");
    if (normalized) allEntries.push(normalized);
  });

  const conflictMap = new Map();
  candidates.forEach((matchKey) => {
    const key = normalizeMatchKey(matchKey);
    if (!key) return;
    const conflicts = allEntries.filter((entry) => {
      if (entry.listType !== opposite) return false;
      if (entry.matchKey !== key) return false;
      if (entry.source === "DRAFT" && Number(entry.listId) === Number(targetListId)) return false;
      return true;
    });
    if (conflicts.length > 0) {
      conflictMap.set(key, conflicts);
      conflicts.forEach((entry) => {
        const sampleKey = `${key}:${entry.listId}:${entry.listType}`;
        if (seen.has(sampleKey)) return;
        seen.add(sampleKey);
        samples.push({
          matchKey: key,
          conflictListId: entry.listId,
          conflictListType: entry.listType,
        });
      });
    }
  });

  return { conflicts: conflictMap, conflictSamples: samples };
}

export function buildImportPlan({
  targetListId,
  targetListType,
  inputMatchKeys,
  existingDraftSameListMatchKeys,
  draftEntries,
  publishedEntries,
}) {
  const uniqueInput = Array.from(new Set((Array.isArray(inputMatchKeys) ? inputMatchKeys : []).map(normalizeMatchKey).filter(Boolean)));
  const existing = new Set((Array.isArray(existingDraftSameListMatchKeys) ? existingDraftSameListMatchKeys : []).map(normalizeMatchKey).filter(Boolean));

  const invalid = [];
  const validCandidates = [];
  uniqueInput.forEach((matchKey) => {
    if (!isValidIsbn(matchKey)) invalid.push(matchKey);
    else validCandidates.push(matchKey);
  });

  const { conflicts, conflictSamples } = findCrossListConflicts({
    targetListId,
    targetListType,
    candidateMatchKeys: validCandidates,
    draftEntries,
    publishedEntries,
  });

  const duplicates = [];
  const accepted = [];
  validCandidates.forEach((matchKey) => {
    if (conflicts.has(matchKey)) return;
    if (existing.has(matchKey)) {
      duplicates.push(matchKey);
      return;
    }
    accepted.push(matchKey);
  });

  return {
    accepted,
    invalid,
    duplicates,
    conflictSamples,
    importedCount: accepted.length,
    skippedDuplicatesCount: duplicates.length,
    invalidCount: invalid.length,
    conflictCount: conflicts.size,
  };
}

export default buildImportPlan;


export function findGlobalConflictSamples({ draftEntries, publishedEntries }) {
  const allEntries = [];
  (Array.isArray(draftEntries) ? draftEntries : []).forEach((entry) => {
    const normalized = normalizeEntry(entry, "DRAFT");
    if (normalized) allEntries.push(normalized);
  });
  (Array.isArray(publishedEntries) ? publishedEntries : []).forEach((entry) => {
    const normalized = normalizeEntry(entry, "PUBLISHED");
    if (normalized) allEntries.push(normalized);
  });

  const byMatchKey = new Map();
  allEntries.forEach((entry) => {
    if (!byMatchKey.has(entry.matchKey)) byMatchKey.set(entry.matchKey, []);
    byMatchKey.get(entry.matchKey).push(entry);
  });

  const samples = [];
  const seen = new Set();
  byMatchKey.forEach((entries, matchKey) => {
    const hasBlack = entries.some((entry) => entry.listType === "BLACKLIST");
    const hasWhite = entries.some((entry) => entry.listType === "WHITELIST");
    if (!hasBlack || !hasWhite) return;
    entries.forEach((entry) => {
      const key = `${matchKey}:${entry.listId}:${entry.listType}`;
      if (seen.has(key)) return;
      seen.add(key);
      samples.push({
        matchKey,
        conflictListId: entry.listId,
        conflictListType: entry.listType,
      });
    });
  });
  return samples;
}
