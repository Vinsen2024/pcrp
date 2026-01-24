function parseJsonArray(raw) {
  if (!raw || typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_error) {
    return [];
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
  return {
    id: row.id,
    status: row.status,
    isActive: row.isActive,
    configVersion: row.configVersion,
    terms,
    cooccurrences,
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

    async getEnabledTermsSnapshot() {
      const rows = await prisma.sensitiveLibraryTerm.findMany({ where: { enabled: true } });
      return rows.map(toTermDto);
    },

    async getEnabledCooccurrenceSnapshot() {
      const rows = await prisma.sensitiveLibraryCooccurrence.findMany({ where: { enabled: true } });
      return rows.map(toCooccurrenceDto);
    },

    async previewDiff({ nextConfigVersion }) {
      const [active, terms, cooccurrences] = await Promise.all([
        prisma.sensitiveLibraryRelease.findFirst({
          where: { status: "PUBLISHED", isActive: true },
        }),
        prisma.sensitiveLibraryTerm.findMany({ where: { enabled: true } }),
        prisma.sensitiveLibraryCooccurrence.findMany({ where: { enabled: true } }),
      ]);

      const currentTermKeys = terms.map(toTermDto).map(canonicalTermKey).filter(Boolean);
      const currentCoKeys = cooccurrences
        .map(toCooccurrenceDto)
        .flatMap((rule) => canonicalCooccurrenceKeys(rule));

      const activeTerms = active ? parseJsonArray(active.termsJson) : [];
      const activeCooccurrences = active ? parseJsonArray(active.cooccurrencesJson) : [];
      const activeTermKeys = activeTerms.map(canonicalTermKey).filter(Boolean);
      const activeCoKeys = activeCooccurrences.flatMap((rule) => canonicalCooccurrenceKeys(rule));

      return {
        nextConfigVersion,
        counts: {
          termsEnabled: currentTermKeys.length,
          cooccurrencesEnabled: cooccurrences.length,
        },
        diffSummary: {
          terms: diffKeySummary(currentTermKeys, activeTermKeys),
          cooccurrences: diffKeySummary(currentCoKeys, activeCoKeys),
        },
      };
    },
  };
}

export default createSensitiveLibraryRepo;
