export const replacementMap = {
  a: ["a", "@", "4"],
  b: ["b", "8"],
  e: ["e", "3"],
  i: ["i", "1", "!"],
  l: ["l", "1", "|"],
  o: ["o", "0"],
  s: ["s", "$", "5"],
  t: ["t", "7"],
};

export function escapeRegex(input) {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function buildVariantRegex(term, options = {}) {
  const chars = Array.from(term);
  const parts = chars.map((ch) => {
    const lower = ch.toLowerCase();
    const replacements = replacementMap[lower];
    if (replacements) {
      return `(?:${replacements.map(escapeRegex).join("|")})`;
    }
    return escapeRegex(ch);
  });
  const gap = options.enableGapTolerance === false ? "" : "[\\s\\W_]*";
  const pattern = parts.join(gap);
  return new RegExp(pattern, "gi");
}

export function buildContext(text, index, length, radius = 15) {
  const start = Math.max(0, index - radius);
  const end = Math.min(text.length, index + length + radius);
  return text.slice(start, end);
}

export function buildMatrixRegex(anchor, context, slop) {
  const safeAnchor = escapeRegex(anchor);
  const safeContext = escapeRegex(context);
  const maxGap = Math.max(0, Number(slop) || 0);
  const gap = `[\\s\\S]{0,${maxGap}}`;
  return [
    new RegExp(`${safeAnchor}${gap}${safeContext}`, "gi"),
    new RegExp(`${safeContext}${gap}${safeAnchor}`, "gi"),
  ];
}

export function buildMatrixPatterns(groups) {
  const patterns = [];
  for (const group of groups) {
    if (!group.enabled) continue;
    const ruleEnabled = group.rule ? group.rule.enabled !== false : true;
    if (!ruleEnabled) continue;
    if (!group.anchors?.length || !group.contexts?.length) continue;
    const slop = Number.isFinite(Number(group.rule?.slop)) ? Number(group.rule.slop) : 0;
    for (const anchor of group.anchors) {
      for (const context of group.contexts) {
        patterns.push({
          groupId: group.id,
          groupName: group.name,
          anchor: anchor.term,
          context: context.term,
          slop,
          regexes: buildMatrixRegex(anchor.term, context.term, slop),
        });
      }
    }
  }
  return patterns;
}

export function normalizeMachineResult(hitCount) {
  if (hitCount === 0) return "WHITE_0";
  return "YELLOW_1";
}

// Backward-compatible export for runMachineReview.js
export function computePatternsSnapshot(groups = []) {
  return {
    matrixPatterns: buildMatrixPatterns(groups),
  };
}
// Load tenant patterns (stub / minimal implementation)
// If you later have a real data source, replace this.
export async function loadTenantPatternData(_tenantId) {
  return [];
}

// Match tenant patterns (stub / minimal implementation)
export function matchTenantPatterns(_text, _patternSnapshot) {
  return [];
}
