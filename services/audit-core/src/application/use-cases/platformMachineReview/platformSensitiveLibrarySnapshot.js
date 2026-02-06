function normalizeLevel(level) {
  const raw = String(level || "").toUpperCase();
  if (["HIGH", "MEDIUM", "LOW"].includes(raw)) return raw;
  return "MEDIUM";
}

function normalizeTerm(term) {
  return {
    ...term,
    language: term?.language || "EN",
    dimension: term?.dimension ? String(term.dimension) : null,
    reasonCode: term?.reasonCode ? String(term.reasonCode) : null,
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

function normalizeEntity(entity) {
  const aliases = Array.isArray(entity?.aliases) ? entity.aliases : [];
  return {
    id: entity?.id,
    type: String(entity?.type || ""),
    name: String(entity?.name || ""),
    aliases: aliases.map((item) => String(item || "")).filter(Boolean),
    dimension: entity?.dimension ? String(entity.dimension) : null,
    reasonCode: entity?.reasonCode ? String(entity.reasonCode) : null,
    level: normalizeLevel(entity?.level),
    enabled: entity?.enabled !== false,
  };
}

function normalizeTheme(theme) {
  return {
    id: theme?.id,
    code: String(theme?.code || ""),
    name: String(theme?.name || ""),
    dimension: theme?.dimension ? String(theme.dimension) : null,
    reasonCode: theme?.reasonCode ? String(theme.reasonCode) : null,
    level: normalizeLevel(theme?.level),
    enabled: theme?.enabled !== false,
  };
}

function emptySnapshot() {
  return {
    configVersion: null,
    terms: [],
    cooccurrences: [],
    lists: { groups: [], items: [] },
    entities: [],
    themes: [],
    source: "none",
    publishedAt: null,
  };
}

export async function resolvePlatformSensitiveLibrarySnapshot(deps) {
  const active = await deps.platformSensitiveLibraryRepo.findActivePublishedRelease();
  if (!active?.configVersion) {
    return emptySnapshot();
  }
  const terms = Array.isArray(active.terms) ? active.terms.map(normalizeTerm) : [];
  const cooccurrences = Array.isArray(active.cooccurrences)
    ? active.cooccurrences.map(normalizeCooccurrence)
    : [];
  const lists = active?.lists && typeof active.lists === "object" ? active.lists : { groups: [], items: [] };
  const groups = Array.isArray(lists.groups) ? lists.groups : [];
  const items = Array.isArray(lists.items) ? lists.items : [];
  const entities = Array.isArray(active.entities) ? active.entities.map(normalizeEntity) : [];
  const themes = Array.isArray(active.themes) ? active.themes.map(normalizeTheme) : [];
  return {
    configVersion: String(active.configVersion),
    terms: terms.filter((item) => item.enabled !== false),
    cooccurrences: cooccurrences.filter((item) => item.enabled !== false),
    lists: {
      groups,
      items,
    },
    entities: entities.filter((item) => item.enabled !== false && item.name),
    themes: themes.filter((item) => item.enabled !== false && (item.code || item.name)),
    source: "published",
    publishedAt: active.publishedAt || null,
  };
}

export default resolvePlatformSensitiveLibrarySnapshot;
