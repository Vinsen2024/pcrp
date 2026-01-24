function normalizeLevel(level) {
  const raw = String(level || "").toUpperCase();
  if (["HIGH", "MEDIUM", "LOW"].includes(raw)) return raw;
  return "MEDIUM";
}

function normalizeTerm(term) {
  return {
    ...term,
    language: term?.language || "EN",
    level: normalizeLevel(term?.level),
  };
}

function normalizeCooccurrence(rule) {
  return {
    ...rule,
    slop: Number.isFinite(Number(rule?.slop)) ? Number(rule.slop) : 60,
    level: normalizeLevel(rule?.level),
    enabled: rule?.enabled !== false,
    companions: Array.isArray(rule?.companions) ? rule.companions.map((item) => String(item)) : [],
  };
}

export async function resolveSensitiveLibrarySnapshot(deps) {
  const active = await deps.sensitiveLibraryRepo.findActivePublishedRelease();
  if (active?.configVersion) {
    const terms = Array.isArray(active.terms) ? active.terms.map(normalizeTerm) : [];
    const cooccurrences = Array.isArray(active.cooccurrences)
      ? active.cooccurrences.map(normalizeCooccurrence)
      : [];
    const lists = active?.lists && typeof active.lists === "object" ? active.lists : { groups: [], items: [] };
    const groups = Array.isArray(lists.groups) ? lists.groups : [];
    const items = Array.isArray(lists.items) ? lists.items : [];
    return {
      configVersion: String(active.configVersion),
      terms: terms.filter((item) => item.enabled !== false),
      cooccurrences: cooccurrences.filter((item) => item.enabled !== false),
      lists: {
        groups,
        items,
      },
      source: "published",
      publishedAt: active.publishedAt || null,
    };
  }

  const legacyTerms = await deps.sensitiveTermRepo.listEnabledTerms();
  return {
    configVersion: null,
    terms: legacyTerms.map((item) => normalizeTerm({ ...item, level: "MEDIUM", language: "EN" })),
    cooccurrences: [],
    lists: { groups: [], items: [] },
    source: "legacy",
    publishedAt: null,
  };
}

export default resolveSensitiveLibrarySnapshot;
