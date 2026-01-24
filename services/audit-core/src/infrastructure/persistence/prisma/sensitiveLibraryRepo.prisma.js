function parseJsonArray(raw) {
  if (!raw || typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_error) {
    return [];
  }
}

function parseJsonObject(raw) {
  if (!raw || typeof raw !== "string") return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch (_error) {
    return null;
  }
}

function normalizeCompanions(input) {
  if (Array.isArray(input)) {
    return input.map((item) => String(item || "").trim()).filter(Boolean);
  }
  if (typeof input !== "string") return [];
  return input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function toCooccurrenceDto(row) {
  return {
    id: row.id,
    anchor: row.anchor,
    companions: parseJsonArray(row.companionsJson),
    slop: row.slop,
    level: row.level,
    enabled: row.enabled,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toTermDto(row) {
  return {
    id: row.id,
    term: row.term,
    language: row.language,
    category: row.category,
    level: row.level,
    enabled: row.enabled,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toReleaseDto(row) {
  const terms = parseJsonArray(row.termsJson);
  const cooccurrences = parseJsonArray(row.cooccurrencesJson);
  const lists = parseJsonObject(row.listsJson) || { groups: [], items: [] };
  const entities = parseJsonArray(row.entitiesJson);
  const themes = parseJsonArray(row.themesJson);
  return {
    id: row.id,
    status: row.status,
    isActive: row.isActive,
    configVersion: row.configVersion,
    terms,
    cooccurrences,
    lists,
    entities,
    themes,
    publishedAt: row.publishedAt,
    publishedById: row.publishedById,
    publishedByName: row.publishedBy?.displayName || row.publishedBy?.username || null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function buildTermWhere({ query, enabled } = {}) {
  const where = {};
  if (query) {
    where.term = { contains: String(query) };
  }
  if (enabled === "true" || enabled === true) where.enabled = true;
  if (enabled === "false" || enabled === false) where.enabled = false;
  return where;
}

function buildCooccurrenceWhere({ query, enabled } = {}) {
  const where = {};
  if (query) {
    where.anchor = { contains: String(query) };
  }
  if (enabled === "true" || enabled === true) where.enabled = true;
  if (enabled === "false" || enabled === false) where.enabled = false;
  return where;
}

function canonicalTermKey(item) {
  return String(item?.term || "").trim().toLowerCase();
}

function canonicalCooccurrenceKeys(rule) {
  const anchor = String(rule?.anchor || "").trim().toLowerCase();
  const slop = Number.isFinite(Number(rule?.slop)) ? Number(rule.slop) : 60;
  const companions = Array.isArray(rule?.companions) ? rule.companions : [];
  return companions
    .map((companion) => String(companion || "").trim().toLowerCase())
    .filter(Boolean)
    .map((companion) => `${anchor}::${companion}::${slop}`);
}

function canonicalEntityKeys(entity) {
  const type = String(entity?.type || "").trim().toLowerCase();
  const name = String(entity?.name || "").trim().toLowerCase();
  if (!type || !name) return [];
  const aliases = Array.isArray(entity?.aliases) ? entity.aliases : [];
  const aliasKeys = aliases
    .map((alias) => String(alias || "").trim().toLowerCase())
    .filter(Boolean)
    .map((alias) => `${type}::alias::${alias}`);
  return [`${type}::${name}`, ...aliasKeys];
}

function canonicalThemeKeys(theme) {
  const code = String(theme?.code || "").trim().toLowerCase();
  const name = String(theme?.name || "").trim().toLowerCase();
  const keys = [];
  if (code) keys.push(`code::${code}`);
  if (name) keys.push(`name::${name}`);
  return keys;
}


function normalizeStringArray(value) {
  if (value == null) return [];
  const list = Array.isArray(value) ? value : [value];
  const normalized = list
    .flatMap((item) => String(item || "").split(","))
    .map((item) => item.trim())
    .filter(Boolean);
  return Array.from(new Set(normalized));
}

function buildRuleAliases(rule, ruleType) {
  const aliases = new Set();
  const add = (value) => {
    if (value == null) return;
    const normalized = String(value).trim();
    if (normalized) aliases.add(normalized);
  };
  add(rule?.ruleId);
  add(rule?.id);
  if (ruleType === "TERM") {
    add(rule?.term);
  }
  if (ruleType === "COOCCURRENCE") {
    add(rule?.anchor);
  }
  if (ruleType === "ENTITY") {
    add(`ENTITY_${rule?.id}`);
    add(rule?.name);
  }
  if (ruleType === "THEME") {
    add(`THEME_${rule?.id}`);
    add(rule?.code);
    add(rule?.name);
  }
  return aliases;
}

function indexCurrentRules({ terms = [], cooccurrences = [], entities = [], themes = [] } = {}) {
  const index = new Map();
  const addRule = (ruleType, rule) => {
    const aliases = buildRuleAliases(rule, ruleType);
    aliases.forEach((alias) => {
      const existing = index.get(alias);
      if (!existing || existing.enabled === false) {
        index.set(alias, { ruleType, enabled: rule?.enabled !== false });
      }
    });
  };
  terms.forEach((rule) => addRule("TERM", rule));
  cooccurrences.forEach((rule) => addRule("COOCCURRENCE", rule));
  entities.forEach((rule) => addRule("ENTITY", rule));
  themes.forEach((rule) => addRule("THEME", rule));
  return index;
}


function guessRuleTypeFromRuleId(ruleId) {
  const raw = String(ruleId || "").toUpperCase();
  if (raw.startsWith("LIST_GROUP_")) return "LIST";
  if (raw.startsWith("ENTITY_")) return "ENTITY";
  if (raw.startsWith("THEME_")) return "THEME";
  if (raw.startsWith("COO") || raw.startsWith("COOCCURRENCE")) return "COOCCURRENCE";
  return "TERM";
}

function parseListGroupId(ruleId) {
  const raw = String(ruleId || "").trim().toUpperCase();
  if (!raw.startsWith("LIST_GROUP_")) return null;
  const idPart = raw.slice("LIST_GROUP_".length);
  const parsed = Number.parseInt(idPart, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function buildListRuleAliases(ruleId, groupId) {
  const aliases = new Set();
  const add = (value) => {
    if (value == null) return;
    const normalized = String(value).trim();
    if (normalized) aliases.add(normalized);
  };
  add(ruleId);
  add(groupId);
  if (groupId != null) add(`LIST_GROUP_${groupId}`);
  return aliases;
}

function resolveDeprecatedMeta(activeRelease) {
  if (!activeRelease) return { deprecatedAt: null, deprecatedBy: null };
  const deprecatedBy = activeRelease.publishedBy?.displayName || activeRelease.publishedBy?.username || null;
  return {
    deprecatedAt: activeRelease.publishedAt || null,
    deprecatedBy,
  };
}

function createMetaItem({
  ruleId,
  ruleType,
  release,
  status,
  deprecatedMeta,
  deprecatedAtOverride = null,
  deprecatedByOverride = null,
}) {
  return {
    ruleId,
    ruleType,
    configVersion: release?.configVersion || null,
    publishedAt: release?.publishedAt || null,
    status,
    deprecatedAt: status === "DEPRECATED" ? deprecatedAtOverride || deprecatedMeta.deprecatedAt : null,
    deprecatedBy: status === "DEPRECATED" ? deprecatedByOverride || deprecatedMeta.deprecatedBy : null,
  };
}

function diffKeySummary(currentKeys, activeKeys) {
  const activeSet = new Set(activeKeys);
  const currentSet = new Set(currentKeys);
  let added = 0;
  let removed = 0;
  currentSet.forEach((key) => {
    if (!activeSet.has(key)) added += 1;
  });
  activeSet.forEach((key) => {
    if (!currentSet.has(key)) removed += 1;
  });
  return { added, removed, changed: added + removed };
}

export function createSensitiveLibraryRepo(prisma) {
  return {
    async listTerms({ page, pageSize, query, enabled }) {
      const safePageSize = Math.min(100, Math.max(1, Number(pageSize) || 20));
      const safePage = Math.max(1, Number(page) || 1);
      const skip = (safePage - 1) * safePageSize;
      const where = buildTermWhere({ query, enabled });
      const [total, items] = await prisma.$transaction([
        prisma.sensitiveLibraryTerm.count({ where }),
        prisma.sensitiveLibraryTerm.findMany({
          where,
          orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
          skip,
          take: safePageSize,
        }),
      ]);
      return {
        total,
        page: safePage,
        pageSize: safePageSize,
        items: items.map(toTermDto),
      };
    },

    async createTerm({ data }) {
      const created = await prisma.sensitiveLibraryTerm.create({ data });
      return toTermDto(created);
    },

    async updateTerm({ id, data }) {
      const updated = await prisma.sensitiveLibraryTerm.update({
        where: { id: Number(id) },
        data,
      });
      return toTermDto(updated);
    },

    async findTermById({ id }) {
      const row = await prisma.sensitiveLibraryTerm.findUnique({ where: { id: Number(id) } });
      return row ? toTermDto(row) : null;
    },

    async toggleTermEnabled({ id, enabled }) {
      const updated = await prisma.sensitiveLibraryTerm.update({
        where: { id: Number(id) },
        data: { enabled: Boolean(enabled) },
      });
      return toTermDto(updated);
    },

    async listCooccurrences({ page, pageSize, query, enabled }) {
      const safePageSize = Math.min(100, Math.max(1, Number(pageSize) || 20));
      const safePage = Math.max(1, Number(page) || 1);
      const skip = (safePage - 1) * safePageSize;
      const where = buildCooccurrenceWhere({ query, enabled });
      const [total, items] = await prisma.$transaction([
        prisma.sensitiveLibraryCooccurrence.count({ where }),
        prisma.sensitiveLibraryCooccurrence.findMany({
          where,
          orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
          skip,
          take: safePageSize,
        }),
      ]);
      return {
        total,
        page: safePage,
        pageSize: safePageSize,
        items: items.map(toCooccurrenceDto),
      };
    },

    async createCooccurrence({ data }) {
      const companions = normalizeCompanions(data.companions);
      const created = await prisma.sensitiveLibraryCooccurrence.create({
        data: {
          anchor: data.anchor,
          companionsJson: JSON.stringify(companions),
          slop: data.slop,
          level: data.level,
          enabled: data.enabled,
        },
      });
      return toCooccurrenceDto(created);
    },

    async updateCooccurrence({ id, data }) {
      const companions = normalizeCompanions(data.companions);
      const updated = await prisma.sensitiveLibraryCooccurrence.update({
        where: { id: Number(id) },
        data: {
          anchor: data.anchor,
          companionsJson: JSON.stringify(companions),
          slop: data.slop,
          level: data.level,
          enabled: data.enabled,
        },
      });
      return toCooccurrenceDto(updated);
    },

    async findCooccurrenceById({ id }) {
      const row = await prisma.sensitiveLibraryCooccurrence.findUnique({ where: { id: Number(id) } });
      return row ? toCooccurrenceDto(row) : null;
    },

    async toggleCooccurrenceEnabled({ id, enabled }) {
      const updated = await prisma.sensitiveLibraryCooccurrence.update({
        where: { id: Number(id) },
        data: { enabled: Boolean(enabled) },
      });
      return toCooccurrenceDto(updated);
    },

    async listReleases({ page, pageSize }) {
      const safePageSize = Math.min(50, Math.max(1, Number(pageSize) || 10));
      const safePage = Math.max(1, Number(page) || 1);
      const skip = (safePage - 1) * safePageSize;
      const [total, items] = await prisma.$transaction([
        prisma.sensitiveLibraryRelease.count(),
        prisma.sensitiveLibraryRelease.findMany({
          include: { publishedBy: true },
          orderBy: [{ isActive: "desc" }, { publishedAt: "desc" }, { id: "desc" }],
          skip,
          take: safePageSize,
        }),
      ]);
      return {
        total,
        page: safePage,
        pageSize: safePageSize,
        items: items.map(toReleaseDto),
      };
    },

    async createDraftRelease() {
      const created = await prisma.sensitiveLibraryRelease.create({
        data: { status: "DRAFT", isActive: false },
        include: { publishedBy: true },
      });
      return toReleaseDto(created);
    },

    async findReleaseById({ id }) {
      const row = await prisma.sensitiveLibraryRelease.findUnique({
        where: { id: Number(id) },
        include: { publishedBy: true },
      });
      return row ? toReleaseDto(row) : null;
    },

    async findActivePublishedRelease() {
      const row = await prisma.sensitiveLibraryRelease.findFirst({
        where: { status: "PUBLISHED", isActive: true },
        include: { publishedBy: true },
        orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      });
      return row ? toReleaseDto(row) : null;
    },

    async listPublishedReleases() {
      const rows = await prisma.sensitiveLibraryRelease.findMany({
        where: { status: "PUBLISHED" },
        include: { publishedBy: true },
        orderBy: [{ isActive: "desc" }, { publishedAt: "desc" }, { id: "desc" }],
      });
      return rows.map(toReleaseDto);
    },

    async publishDraftRelease({ draftId, publishedById, configVersion, snapshot }) {
      const publishedAt = new Date();
      const result = await prisma.$transaction(async (tx) => {
        const draft = await tx.sensitiveLibraryRelease.findUnique({
          where: { id: Number(draftId) },
        });
        if (!draft) {
          const error = new Error("draft not found");
          error.status = 404;
          throw error;
        }
        if (draft.status !== "DRAFT") {
          const error = new Error("only draft can be published");
          error.status = 400;
          throw error;
        }
        await tx.sensitiveLibraryRelease.updateMany({
          where: { isActive: true },
          data: { isActive: false },
        });
        await tx.sensitiveLibraryRelease.update({
          where: { id: draft.id },
          data: {
            status: "PUBLISHED",
            isActive: true,
            configVersion,
            termsJson: JSON.stringify(snapshot.terms || []),
            cooccurrencesJson: JSON.stringify(snapshot.cooccurrences || []),
            listsJson: JSON.stringify(snapshot.lists || { groups: [], items: [] }),
            entitiesJson: JSON.stringify(snapshot.entities || []),
            themesJson: JSON.stringify(snapshot.themes || []),
            publishedAt,
            publishedById: Number(publishedById),
          },
        });
        return tx.sensitiveLibraryRelease.findUnique({
          where: { id: draft.id },
          include: { publishedBy: true },
        });
      });
      return result ? toReleaseDto(result) : null;
    },

    async activateRelease({ id }) {
      const activated = await prisma.$transaction(async (tx) => {
        const target = await tx.sensitiveLibraryRelease.findUnique({
          where: { id: Number(id) },
        });
        if (!target || target.status !== "PUBLISHED") {
          const error = new Error("published release not found");
          error.status = 404;
          throw error;
        }
        await tx.sensitiveLibraryRelease.updateMany({
          where: { isActive: true },
          data: { isActive: false },
        });
        await tx.sensitiveLibraryRelease.update({
          where: { id: target.id },
          data: { isActive: true },
        });
        return tx.sensitiveLibraryRelease.findUnique({
          where: { id: target.id },
          include: { publishedBy: true },
        });
      });
      return activated ? toReleaseDto(activated) : null;
    },


    async getRulesMeta({ ruleIds, configVersions, ruleType, tenantId } = {}) {
      const normalizedRuleIds = normalizeStringArray(ruleIds);
      const normalizedVersions = normalizeStringArray(configVersions);
      const normalizedRuleType = ruleType ? String(ruleType).toUpperCase() : null;

      const entityMode = normalizedRuleType === "ENTITY";
      const themeMode = normalizedRuleType === "THEME";
      if ((entityMode || themeMode) && tenantId == null) {
        const error = new Error("tenantId is required for entity/theme meta");
        error.status = 400;
        throw error;
      }
      const releasesPromise = normalizedVersions.length
        ? prisma.sensitiveLibraryRelease.findMany({
            where: { status: "PUBLISHED", configVersion: { in: normalizedVersions } },
            include: { publishedBy: true },
            orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
          })
        : prisma.sensitiveLibraryRelease.findMany({
            where: { status: "PUBLISHED", isActive: true },
            include: { publishedBy: true },
            orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
            take: 1,
          });

      const activeReleasePromise = prisma.sensitiveLibraryRelease.findFirst({
        where: { status: "PUBLISHED", isActive: true },
        include: { publishedBy: true },
        orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      });

      const listMode = normalizedRuleType === "LIST";
      const currentGroupsPromise = listMode && tenantId != null
        ? prisma.sensitiveListGroup.findMany({ where: { tenantId: Number(tenantId) } })
        : Promise.resolve([]);
      const currentEntitiesPromise = entityMode && tenantId != null
        ? prisma.sensitiveEntity.findMany({ where: { tenantId: Number(tenantId) } })
        : Promise.resolve([]);
      const currentThemesPromise = themeMode && tenantId != null
        ? prisma.sensitiveTheme.findMany({ where: { tenantId: Number(tenantId) } })
        : Promise.resolve([]);

      const [releases, activeRelease, currentTerms, currentCooccurrences, currentGroups, currentEntities, currentThemes] = await Promise.all([
        releasesPromise,
        activeReleasePromise,
        listMode || entityMode || themeMode ? Promise.resolve([]) : prisma.sensitiveLibraryTerm.findMany(),
        listMode || entityMode || themeMode ? Promise.resolve([]) : prisma.sensitiveLibraryCooccurrence.findMany(),
        currentGroupsPromise,
        currentEntitiesPromise,
        currentThemesPromise,
      ]);

      const releaseByVersion = new Map();
      releases.forEach((release) => {
        if (release?.configVersion) {
          releaseByVersion.set(String(release.configVersion), release);
        }
      });

      const deprecatedMeta = resolveDeprecatedMeta(activeRelease);
      const currentIndex = listMode
        ? (() => {
            const index = new Map();
            currentGroups.forEach((group) => {
              const aliases = buildListRuleAliases(group.id, group.id);
              aliases.forEach((alias) => {
                index.set(String(alias), {
                  ruleType: "LIST",
                  enabled: group.enabled,
                  group,
                });
              });
            });
            return index;
          })()
        : indexCurrentRules({
            terms: currentTerms,
            cooccurrences: currentCooccurrences,
            entities: currentEntities,
            themes: currentThemes,
          });

      const versionsToProcess = normalizedVersions.length
        ? normalizedVersions
        : activeRelease?.configVersion
          ? [String(activeRelease.configVersion)]
          : [];

      const items = [];
      const seenKeys = new Set();
      const targetRuleSet = normalizedRuleIds.length ? new Set(normalizedRuleIds) : null;

      const pushItem = (item) => {
        const key = `${item.ruleId}::${item.configVersion || ""}`;
        if (seenKeys.has(key)) return;
        seenKeys.add(key);
        items.push(item);
      };

      versionsToProcess.forEach((version) => {
        const release = releaseByVersion.get(version) || null;
        const terms = release ? parseJsonArray(release.termsJson) : [];
        const cooccurrences = release ? parseJsonArray(release.cooccurrencesJson) : [];
        const lists = release ? parseJsonObject(release.listsJson) || { groups: [], items: [] } : { groups: [], items: [] };
        const entities = release ? parseJsonArray(release.entitiesJson) : [];
        const themes = release ? parseJsonArray(release.themesJson) : [];

        const handleRule = (nextRuleType, rule) => {
          const aliases = listMode
            ? buildListRuleAliases(`LIST_GROUP_${rule?.id ?? ""}`, rule?.id)
            : buildRuleAliases(rule, nextRuleType);
          const fallbackId = listMode
            ? `LIST_GROUP_${rule?.id ?? ""}`
            : nextRuleType === "TERM"
              ? rule?.term
              : nextRuleType === "COOCCURRENCE"
                ? rule?.anchor
                : nextRuleType === "ENTITY"
                  ? `ENTITY_${rule?.id ?? ""}`
                  : `THEME_${rule?.id ?? ""}`;
          const ruleId = String(rule?.ruleId ?? rule?.id ?? fallbackId ?? "").trim();
          if (!ruleId) return;
          if (targetRuleSet && !Array.from(aliases).some((alias) => targetRuleSet.has(String(alias)))) return;
          const current = Array.from(aliases).map((alias) => currentIndex.get(String(alias))).find(Boolean);
          const status = !current || current.enabled === false ? "DEPRECATED" : "ACTIVE";
          const deprecatedAtOverride = listMode && status === "DEPRECATED" ? current?.group?.updatedAt || null : null;
          pushItem(
            createMetaItem({
              ruleId,
              ruleType: nextRuleType,
              release,
              status,
              deprecatedMeta,
              deprecatedAtOverride,
            })
          );
        };

        if (listMode) {
          const listGroups = Array.isArray(lists.groups) ? lists.groups : [];
          listGroups.forEach((group) => handleRule("LIST", group));
        } else if (entityMode) {
          entities.forEach((entity) => handleRule("ENTITY", entity));
        } else if (themeMode) {
          themes.forEach((theme) => handleRule("THEME", theme));
        } else {
          terms.forEach((rule) => handleRule("TERM", rule));
          cooccurrences.forEach((rule) => handleRule("COOCCURRENCE", rule));
        }
      });

      if (targetRuleSet && versionsToProcess.length) {
        versionsToProcess.forEach((version) => {
          const release = releaseByVersion.get(version) || null;
          targetRuleSet.forEach((ruleId) => {
            const key = `${ruleId}::${version}`;
            if (seenKeys.has(key)) return;
            const parsedGroupId = listMode ? parseListGroupId(ruleId) : null;
            const current = parsedGroupId != null ? currentIndex.get(`LIST_GROUP_${parsedGroupId}`) : null;
            const deprecatedAtOverride = listMode ? current?.group?.updatedAt || null : null;
            pushItem(
              createMetaItem({
                ruleId,
                ruleType: listMode ? "LIST" : guessRuleTypeFromRuleId(ruleId),
                release,
                status: "DEPRECATED",
                deprecatedMeta,
                deprecatedAtOverride,
              })
            );
          });
        });
      }

      return { items };
    },

    async getEnabledTermsSnapshot() {
      const rows = await prisma.sensitiveLibraryTerm.findMany({ where: { enabled: true } });
      return rows.map(toTermDto);
    },

    async getEnabledCooccurrenceSnapshot() {
      const rows = await prisma.sensitiveLibraryCooccurrence.findMany({ where: { enabled: true } });
      return rows.map(toCooccurrenceDto);
    },

    async previewDiff({ nextConfigVersion, tenantId } = {}) {
      const tenantWhere = tenantId != null ? { tenantId: Number(tenantId), enabled: true } : null;
      const [active, terms, cooccurrences, entities, themes] = await Promise.all([
        prisma.sensitiveLibraryRelease.findFirst({
          where: { status: "PUBLISHED", isActive: true },
        }),
        prisma.sensitiveLibraryTerm.findMany({ where: { enabled: true } }),
        prisma.sensitiveLibraryCooccurrence.findMany({ where: { enabled: true } }),
        tenantWhere ? prisma.sensitiveEntity.findMany({ where: tenantWhere }) : Promise.resolve([]),
        tenantWhere ? prisma.sensitiveTheme.findMany({ where: tenantWhere }) : Promise.resolve([]),
      ]);

      const currentTermKeys = terms.map(toTermDto).map(canonicalTermKey).filter(Boolean);
      const currentCoKeys = cooccurrences
        .map(toCooccurrenceDto)
        .flatMap((rule) => canonicalCooccurrenceKeys(rule));
      const currentEntityKeys = entities.flatMap((entity) =>
        canonicalEntityKeys({
          ...entity,
          aliases: parseJsonArray(entity.aliasesJson),
        })
      );
      const currentThemeKeys = themes.flatMap((theme) => canonicalThemeKeys(theme));

      const activeTerms = active ? parseJsonArray(active.termsJson) : [];
      const activeCooccurrences = active ? parseJsonArray(active.cooccurrencesJson) : [];
      const activeEntities = active ? parseJsonArray(active.entitiesJson) : [];
      const activeThemes = active ? parseJsonArray(active.themesJson) : [];
      const activeTermKeys = activeTerms.map(canonicalTermKey).filter(Boolean);
      const activeCoKeys = activeCooccurrences.flatMap((rule) => canonicalCooccurrenceKeys(rule));
      const activeEntityKeys = activeEntities.flatMap((entity) => canonicalEntityKeys(entity));
      const activeThemeKeys = activeThemes.flatMap((theme) => canonicalThemeKeys(theme));

      return {
        nextConfigVersion,
        counts: {
          termsEnabled: currentTermKeys.length,
          cooccurrencesEnabled: cooccurrences.length,
          entitiesEnabled: entities.length,
          themesEnabled: themes.length,
        },
        diffSummary: {
          terms: diffKeySummary(currentTermKeys, activeTermKeys),
          cooccurrences: diffKeySummary(currentCoKeys, activeCoKeys),
          entities: diffKeySummary(currentEntityKeys, activeEntityKeys),
          themes: diffKeySummary(currentThemeKeys, activeThemeKeys),
        },
      };
    },
  };
}

export default createSensitiveLibraryRepo;
