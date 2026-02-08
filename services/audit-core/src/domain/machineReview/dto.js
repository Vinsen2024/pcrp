export const SCAN_PROVIDER = {
  LOCAL: "LOCAL",
  PLATFORM: "PLATFORM",
};

export const SCAN_HIT_TYPE = {
  SINGLE: "SINGLE",
  COMPOSITE: "COMPOSITE",
  ENTITY: "ENTITY",
  DIMENSION: "DIMENSION",
  LIST: "LIST",
  PATTERN: "PATTERN",
};

export const SCAN_LEVEL = {
  HIGH: "HIGH",
  MEDIUM: "MEDIUM",
  LOW: "LOW",
};

export function createEmptyScanResult({ provider, configVersion = null, meta = null } = {}) {
  return {
    provider: provider || SCAN_PROVIDER.LOCAL,
    configVersion: configVersion ?? null,
    jobSummary: {
      totalHits: 0,
      byType: {},
      byLevel: {},
      meta: meta ?? null,
    },
    hits: [],
  };
}

export function incrementSummary(summary, { type, level }) {
  summary.totalHits += 1;
  summary.byType[type] = (summary.byType[type] || 0) + 1;
  if (level) {
    summary.byLevel[level] = (summary.byLevel[level] || 0) + 1;
  }
}
