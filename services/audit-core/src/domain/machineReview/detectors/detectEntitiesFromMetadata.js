function normalizeValue(value) {
  if (value == null) return "";
  return String(value)
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function mapContributorField(role) {
  const raw = String(role || "").trim().toUpperCase();
  if (raw === "AUTHOR") return "author";
  if (raw === "TRANSLATOR") return "translator";
  if (raw === "EDITOR") return "editor";
  return "contributor_other";
}

function buildAliasIndex(entity) {
  const primary = normalizeValue(entity?.name);
  const aliases = Array.isArray(entity?.aliases) ? entity.aliases : [];
  const index = new Map();
  if (primary) {
    index.set(primary, { matchedBy: "PRIMARY", display: entity.name });
  }
  aliases.forEach((alias) => {
    const normalized = normalizeValue(alias);
    if (!normalized || index.has(normalized)) return;
    index.set(normalized, { matchedBy: "ALIAS", display: alias });
  });
  return index;
}

function createExplain({ entity, matchedBy, configVersion }) {
  return {
    source: "METADATA",
    matchedBy,
    ruleId: `ENTITY_${entity.id}`,
    ruleType: "ENTITY",
    entityType: entity.type,
    configVersion: configVersion ?? null,
    evidence: {
      entityId: entity?.id ?? null,
      dimension: entity?.dimension ?? null,
      reasonCode: entity?.reasonCode ?? null,
    },
  };
}

function createHit({ entity, field, matchedBy, matchedValue, configVersion }) {
  return {
    type: "ENTITY",
    field,
    level: entity.level,
    dimension: entity.type,
    termMain: entity.name,
    termCompanions: [],
    location: {
      source: "METADATA",
      field,
      chapter: null,
      page: null,
      paragraph: null,
      value: matchedValue,
    },
    explain: createExplain({ entity, matchedBy, configVersion }),
  };
}

function detectContributorEntities({ contributors, entities, configVersion }) {
  const hits = [];
  const seen = new Set();
  const candidateEntities = entities.filter((entity) => entity.type === "CONTRIBUTOR");
  if (!candidateEntities.length) return hits;

  const contributorList = Array.isArray(contributors) ? contributors : [];
  contributorList.forEach((contributor) => {
    const matchedValue = String(contributor?.name || "").trim();
    if (!matchedValue) return;
    const normalizedContributor = normalizeValue(matchedValue);
    candidateEntities.forEach((entity) => {
      const aliasIndex = buildAliasIndex(entity);
      const matchedMeta = aliasIndex.get(normalizedContributor);
      if (!matchedMeta) return;
      const field = mapContributorField(contributor?.role);
      const ruleId = `ENTITY_${entity.id}`;
      const dedupeKey = `${ruleId}::${field}::${normalizedContributor}`;
      if (seen.has(dedupeKey)) return;
      seen.add(dedupeKey);
      hits.push(
        createHit({
          entity,
          field,
          matchedBy: matchedMeta.matchedBy,
          matchedValue,
          configVersion,
        })
      );
    });
  });
  return hits;
}

function detectPublisherEntities({ publisher, entities, configVersion }) {
  const matchedValue = String(publisher || "").trim();
  if (!matchedValue) return [];
  const normalizedPublisher = normalizeValue(matchedValue);
  const hits = [];
  const seen = new Set();
  entities
    .filter((entity) => entity.type === "PUBLISHER")
    .forEach((entity) => {
      const aliasIndex = buildAliasIndex(entity);
      const matchedMeta = aliasIndex.get(normalizedPublisher);
      if (!matchedMeta) return;
      const ruleId = `ENTITY_${entity.id}`;
      const dedupeKey = `${ruleId}::publisher::${normalizedPublisher}`;
      if (seen.has(dedupeKey)) return;
      seen.add(dedupeKey);
      hits.push(
        createHit({
          entity,
          field: "publisher",
          matchedBy: matchedMeta.matchedBy,
          matchedValue,
          configVersion,
        })
      );
    });
  return hits;
}

export function detectEntitiesFromMetadata({ metadata, snapshot }) {
  const entities = Array.isArray(snapshot?.entities) ? snapshot.entities : [];
  if (!entities.length) return [];
  const configVersion = snapshot?.configVersion ?? null;
  const contributors = metadata?.contributors ?? [];
  const publisher = metadata?.publisher ?? "";

  return [
    ...detectContributorEntities({ contributors, entities, configVersion }),
    ...detectPublisherEntities({ publisher, entities, configVersion }),
  ];
}

export default detectEntitiesFromMetadata;
