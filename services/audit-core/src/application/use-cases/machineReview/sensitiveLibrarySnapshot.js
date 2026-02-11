function normalizeLevel(level) {
  const raw = String(level || "").toUpperCase();
  if (["HIGH", "MEDIUM", "LOW"].includes(raw)) return raw;
  return "MEDIUM";
}

function normalizeStringList(values) {
  return Array.isArray(values)
    ? values.map((item) => String(item || "").trim()).filter(Boolean)
    : [];
}

function normalizeTerm(term) {
  const canonical = String(term?.term || "");
  const language = term?.language || "EN";
  const aliases = normalizeStringList(term?.aliases);
  const variants = normalizeStringList(term?.variants);
  const synonyms = normalizeStringList(term?.synonyms);
  return {
    ...term,
    term: canonical,
    language,
    dimension: term?.dimension ? String(term.dimension) : null,
    reasonCode: term?.reasonCode ? String(term.reasonCode) : null,
    level: normalizeLevel(term?.level),
    elementId: term?.id != null ? `TERM:${term.id}` : canonical ? `TERM:${canonical}` : null,
    elementKind: "TERM",
    canonical,
    aliases,
    variants,
    synonyms,
    variantGenerated: true,
    variantStrategy: "VARIANT_REGEX",
  };
}

function normalizeCooccurrence(rule) {
  const anchor = String(rule?.anchor || "").trim();
  const companions = Array.isArray(rule?.companions) ? rule.companions.map((item) => String(item)) : [];
  return {
    ...rule,
    anchor,
    slop: Number.isFinite(Number(rule?.slop)) ? Number(rule.slop) : 60,
    level: normalizeLevel(rule?.level),
    enabled: rule?.enabled !== false,
    companions,
    elementId: rule?.id != null ? `COOCCUR:${rule.id}` : anchor ? `COOCCUR:${anchor}` : null,
    elementKind: "COOCCUR",
    canonical: anchor,
    language: null,
    aliases: [],
    variants: [],
    synonyms: [],
    relation: {
      anchor,
      companions,
    },
  };
}

function normalizeEntity(entity) {
  const aliases = normalizeStringList(entity?.aliases);
  const canonical = String(entity?.name || "");
  return {
    id: entity?.id,
    type: String(entity?.type || ""),
    name: canonical,
    aliases,
    dimension: entity?.dimension ? String(entity.dimension) : null,
    reasonCode: entity?.reasonCode ? String(entity.reasonCode) : null,
    level: normalizeLevel(entity?.level),
    enabled: entity?.enabled !== false,
    elementId: entity?.id != null ? `ENTITY:${entity.id}` : canonical ? `ENTITY:${canonical}` : null,
    elementKind: "ENTITY",
    canonical,
    language: null,
    variants: [],
    synonyms: [],
  };
}

function normalizeTheme(theme) {
  const canonical = String(theme?.name || theme?.code || "");
  const aliases = normalizeStringList(theme?.aliases);
  const variants = normalizeStringList(theme?.variants);
  const synonyms = normalizeStringList(theme?.synonyms);
  return {
    id: theme?.id,
    code: String(theme?.code || ""),
    name: String(theme?.name || ""),
    dimension: theme?.dimension ? String(theme.dimension) : null,
    reasonCode: theme?.reasonCode ? String(theme.reasonCode) : null,
    level: normalizeLevel(theme?.level),
    enabled: theme?.enabled !== false,
    elementId: theme?.id != null ? `THEME:${theme.id}` : canonical ? `THEME:${canonical}` : null,
    elementKind: "THEME",
    canonical,
    language: null,
    aliases,
    variants,
    synonyms,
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

export async function resolveSensitiveLibrarySnapshot(deps, tenantId) {
  const active = await deps.sensitiveLibraryRepo.findActivePublishedRelease({ tenantId });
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

export default resolveSensitiveLibrarySnapshot;
