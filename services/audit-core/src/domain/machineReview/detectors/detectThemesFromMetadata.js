function normalizeValue(value) {
  if (value == null) return "";
  return String(value)
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function createExplain({ theme, matchedBy, configVersion }) {
  return {
    source: "METADATA",
    matchedBy,
    ruleId: `THEME_${theme.id}`,
    ruleType: "THEME",
    configVersion: configVersion ?? null,
    evidence: {
      themeId: theme?.id ?? null,
      dimension: theme?.dimension ?? null,
      reasonCode: theme?.reasonCode ?? null,
    },
  };
}

function createHit({ theme, field, matchedBy, matchedValue, configVersion }) {
  return {
    type: "THEME",
    field,
    level: theme.level,
    dimension: "THEME",
    termMain: theme.name,
    termCompanions: [],
    location: {
      source: "METADATA",
      field,
      chapter: null,
      page: null,
      paragraph: null,
      value: matchedValue,
    },
    explain: createExplain({ theme, matchedBy, configVersion }),
  };
}

function matchTheme({ theme, candidateCode, candidateName }) {
  const normalizedCode = normalizeValue(candidateCode);
  if (normalizedCode && normalizedCode === normalizeValue(theme.code)) {
    return { matchedBy: "CODE", matchedValue: candidateCode };
  }
  const normalizedName = normalizeValue(candidateName);
  if (normalizedName && normalizedName === normalizeValue(theme.name)) {
    return { matchedBy: "PRIMARY", matchedValue: candidateName };
  }
  const aliases = Array.isArray(theme?.aliases) ? theme.aliases : [];
  for (const alias of aliases) {
    const normalizedAlias = normalizeValue(alias);
    if (normalizedAlias && normalizedAlias === normalizedName) {
      return { matchedBy: "ALIAS", matchedValue: candidateName };
    }
  }
  const variants = Array.isArray(theme?.variants) ? theme.variants : [];
  for (const variant of variants) {
    const normalizedVariant = normalizeValue(variant);
    if (normalizedVariant && normalizedVariant === normalizedName) {
      return { matchedBy: "VARIANT", matchedValue: candidateName };
    }
  }
  const synonyms = Array.isArray(theme?.synonyms) ? theme.synonyms : [];
  for (const synonym of synonyms) {
    const normalizedSynonym = normalizeValue(synonym);
    if (normalizedSynonym && normalizedSynonym === normalizedName) {
      return { matchedBy: "SYNONYM", matchedValue: candidateName };
    }
  }
  return null;
}

function detectFromThemeList({ themeInputs, themes, configVersion, field }) {
  const hits = [];
  const seen = new Set();
  const list = Array.isArray(themeInputs) ? themeInputs : [];
  list.forEach((item) => {
    const candidateCode = item?.code == null ? "" : String(item.code);
    const candidateName = item?.name == null ? "" : String(item.name);
    themes.forEach((theme) => {
      const matched = matchTheme({ theme, candidateCode, candidateName });
      if (!matched) return;
      const dedupeKey = `${theme.id}::${field}::${normalizeValue(matched.matchedValue)}`;
      if (seen.has(dedupeKey)) return;
      seen.add(dedupeKey);
      hits.push(
        createHit({
          theme,
          field,
          matchedBy: matched.matchedBy,
          matchedValue: matched.matchedValue,
          configVersion,
        })
      );
    });
  });
  return hits;
}

function detectFromSeries({ series, themes, configVersion }) {
  const matchedValue = String(series || "").trim();
  if (!matchedValue) return [];
  const hits = [];
  const seen = new Set();
  themes.forEach((theme) => {
    const matched = matchTheme({ theme, candidateCode: "", candidateName: matchedValue });
    if (!matched) return;
    const dedupeKey = `${theme.id}::series::${normalizeValue(matched.matchedValue)}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    hits.push(
      createHit({
        theme,
        field: "series",
        matchedBy: matched.matchedBy,
        matchedValue,
        configVersion,
      })
    );
  });
  return hits;
}

export function detectThemesFromMetadata({ metadata, snapshot }) {
  const themes = Array.isArray(snapshot?.themes) ? snapshot.themes : [];
  if (!themes.length) return [];
  const configVersion = snapshot?.configVersion ?? null;
  const themeInputs = metadata?.themes ?? [];
  const series = metadata?.series ?? "";

  return [
    ...detectFromThemeList({ themeInputs, themes, configVersion, field: "theme" }),
    ...detectFromSeries({ series, themes, configVersion }),
  ];
}

export default detectThemesFromMetadata;
