import { prisma } from "./prisma.js";

function safeParseJson(raw) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (_error) {
    return null;
  }
}

function findOccurrences(text, term) {
  const hits = [];
  if (!term) return hits;
  const lowerText = text.toLowerCase();
  const lowerTerm = term.toLowerCase();
  let idx = lowerText.indexOf(lowerTerm);
  while (idx !== -1) {
    hits.push({ start: idx, end: idx + term.length });
    idx = lowerText.indexOf(lowerTerm, idx + 1);
  }
  return hits;
}

function normalizeHighlights(highlights) {
  if (!Array.isArray(highlights)) return [];
  return highlights.filter(Boolean);
}

function isValidNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function resolveOffsets(offsetStart, offsetEnd, evidence) {
  let start = offsetStart;
  let end = offsetEnd;
  if (!isValidNumber(start) || !isValidNumber(end)) {
    const highlights = Array.isArray(evidence?.highlights) ? evidence.highlights : [];
    const firstHit = highlights.find((hit) => (
      hit && isValidNumber(hit.start) && isValidNumber(hit.end)
    ));
    if (firstHit) {
      start = firstHit.start;
      end = firstHit.end;
    }
  }
  if (!isValidNumber(start)) start = 0;
  if (!isValidNumber(end)) end = start;
  return { offsetStart: start, offsetEnd: end };
}

function buildPatternEvidence({
  pattern,
  tag,
  score,
  segmentIndex,
  segmentSource,
  highlights,
  suppressed,
  suppressedReason,
  patternType,
  termGroupId,
  anchorGroupId,
  contextGroupId,
  distance,
  scope,
  excludeGroupId,
  excludeDistance,
}) {
  return {
    patternId: pattern.id,
    patternName: pattern.name,
    tag,
    score,
    segmentIndex,
    segmentSource,
    highlights: normalizeHighlights(highlights),
    suppressed: Boolean(suppressed),
    suppressedReason: suppressedReason || null,
    patternType,
    termGroupId,
    anchorGroupId,
    contextGroupId,
    distance,
    scope,
    excludeGroupId,
    excludeDistance,
  };
}

function buildPatternFinding({
  jobId,
  taskId,
  source,
  tag,
  term,
  variant,
  evidence,
  segment,
  offsetStart,
  offsetEnd,
}) {
  const safeTerm = typeof term === "string" && term ? term : "-";
  const resolvedOffsets = resolveOffsets(offsetStart, offsetEnd, evidence);
  return {
    ...(jobId ? { jobId } : {}),
    ...(taskId ? { taskId } : {}),
    source,
    dimension: tag,
    term: safeTerm,
    variant,
    context: JSON.stringify(evidence),
    chapter: segment?.chapter ? String(segment.chapter) : null,
    page: segment?.page ? String(segment.page) : null,
    paragraph: segment?.paragraph ? String(segment.paragraph) : null,
    offsetStart: resolvedOffsets.offsetStart,
    offsetEnd: resolvedOffsets.offsetEnd,
  };
}

function computePatternsSnapshot(patterns) {
  if (!patterns.length) return null;
  const latest = patterns.reduce((current, pattern) => {
    if (!pattern.updatedAt) return current;
    const time = pattern.updatedAt instanceof Date ? pattern.updatedAt.getTime() : new Date(pattern.updatedAt).getTime();
    if (!current || time > current) return time;
    return current;
  }, null);
  return latest ? new Date(latest).toISOString() : null;
}

function isSnapshotStale(currentSnapshot, jobSnapshot) {
  return Boolean(currentSnapshot && jobSnapshot && currentSnapshot !== jobSnapshot);
}

function matchTenantPatterns({ segments, tenantPatterns, jobId, taskId, baseIndex = 0 }) {
  const findings = [];
  const summary = { totalHits: 0, categories: {} };
  const signalMap = new Map();

  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    const text = String(segment?.text || "");
    if (!text) continue;
    const source = String(segment?.source || "TEXT").toUpperCase();
    const segmentIndex = baseIndex + index;
    for (const pattern of tenantPatterns) {
      const tag = pattern.tag || "未分类";
      if (pattern.type === "simple_hit") {
        const groupId = pattern.config?.termGroupId;
        const terms = groupId ? pattern.groupMap.get(groupId) || [] : [];
        for (const term of terms) {
          const safeTerm = typeof term === "string" && term ? term : "-";
          const positions = findOccurrences(text, safeTerm);
          for (const pos of positions) {
            const evidence = buildPatternEvidence({
              pattern,
              tag,
              score: pattern.score,
              segmentIndex,
              segmentSource: source,
              highlights: [{ term: safeTerm, start: pos.start, end: pos.end }],
              patternType: pattern.type,
              termGroupId: groupId ?? null,
            });
            findings.push(buildPatternFinding({
              jobId,
              taskId,
              source,
              tag,
              term: safeTerm,
              variant: pattern.name,
              evidence,
              segment,
              offsetStart: pos.start,
              offsetEnd: pos.end,
            }));
            summary.totalHits += 1;
            summary.categories[tag] = (summary.categories[tag] || 0) + 1;

            const agg = signalMap.get(tag) || { tag, scoreTotal: 0, count: 0, sample: evidence };
            agg.scoreTotal += Number(pattern.score) || 0;
            agg.count += 1;
            agg.sample = agg.sample || evidence;
            signalMap.set(tag, agg);
          }
        }
      }
      if (pattern.type === "near") {
        const anchorGroupId = pattern.config?.anchorGroupId;
        const contextGroupId = pattern.config?.contextGroupId;
        const distance = Number(pattern.config?.distance ?? 0);
        const excludeGroupId = pattern.config?.excludeGroupId;
        const excludeDistance = Number(pattern.config?.excludeDistance ?? distance);
        const anchorTerms = anchorGroupId ? pattern.groupMap.get(anchorGroupId) || [] : [];
        const contextTerms = contextGroupId ? pattern.groupMap.get(contextGroupId) || [] : [];
        const excludeTerms = excludeGroupId ? pattern.groupMap.get(excludeGroupId) || [] : [];
        const excludeHits = excludeTerms.flatMap((term) => (
          findOccurrences(text, term).map((hit) => ({ ...hit, term }))
        ));
        for (const anchorTerm of anchorTerms) {
          const safeAnchorTerm = typeof anchorTerm === "string" && anchorTerm ? anchorTerm : "-";
          const anchorHits = findOccurrences(text, safeAnchorTerm).map((hit) => ({ ...hit, term: safeAnchorTerm }));
          for (const contextTerm of contextTerms) {
            const safeContextTerm = typeof contextTerm === "string" && contextTerm ? contextTerm : "-";
            const contextHits = findOccurrences(text, safeContextTerm).map((hit) => ({ ...hit, term: safeContextTerm }));
            for (const anchorHit of anchorHits) {
              const suppressedMatch = excludeDistance > 0
                ? excludeHits.find((excludeHit) => Math.abs(excludeHit.start - anchorHit.start) <= excludeDistance)
                : null;
              for (const contextHit of contextHits) {
                const gap = Math.abs(anchorHit.start - contextHit.start);
                if (gap > distance) continue;
                const evidence = buildPatternEvidence({
                  pattern,
                  tag,
                  score: pattern.score,
                  segmentIndex,
                  segmentSource: source,
                  highlights: [
                    { term: anchorHit.term || "-", start: anchorHit.start, end: anchorHit.end },
                    { term: contextHit.term || "-", start: contextHit.start, end: contextHit.end },
                  ],
                  suppressed: Boolean(suppressedMatch),
                  suppressedReason: suppressedMatch
                    ? `命中排除词「${suppressedMatch.term}」，距离 ≤ ${excludeDistance}`
                    : null,
                  patternType: pattern.type,
                  anchorGroupId: anchorGroupId ?? null,
                  contextGroupId: contextGroupId ?? null,
                  distance,
                  scope: pattern.config?.scope ?? null,
                  excludeGroupId: excludeGroupId ?? null,
                  excludeDistance,
                });
                findings.push(buildPatternFinding({
                  jobId,
                  taskId,
                  source,
                  tag,
                  term: anchorHit.term || "-",
                  variant: contextHit.term,
                  evidence,
                  segment,
                  offsetStart: anchorHit.start,
                  offsetEnd: anchorHit.end,
                }));
                if (suppressedMatch) continue;
                summary.totalHits += 1;
                summary.categories[tag] = (summary.categories[tag] || 0) + 1;

                const agg = signalMap.get(tag) || { tag, scoreTotal: 0, count: 0, sample: evidence };
                agg.scoreTotal += Number(pattern.score) || 0;
                agg.count += 1;
                agg.sample = agg.sample || evidence;
                signalMap.set(tag, agg);
              }
            }
          }
        }
      }
    }
  }

  return { findings, summary, signalMap };
}

async function loadTenantPatternData(tenantId, patternIds) {
  if (!tenantId) return [];
  const usePatternIds = Array.isArray(patternIds) && patternIds.length > 0;
  const patterns = await prisma.tenantPattern.findMany({
    where: {
      tenantId,
      ...(usePatternIds ? { id: { in: patternIds.map((id) => Number(id)) } } : { enabled: true }),
    },
    orderBy: { updatedAt: "desc" },
  });
  if (!patterns.length) return [];

  const groupIds = new Set();
  const parsed = patterns.map((pattern) => {
    const config = safeParseJson(pattern.configJson) || {};
    if (pattern.type === "simple_hit" && config.termGroupId) groupIds.add(config.termGroupId);
    if (pattern.type === "near") {
      if (config.anchorGroupId) groupIds.add(config.anchorGroupId);
      if (config.contextGroupId) groupIds.add(config.contextGroupId);
      if (config.excludeGroupId) groupIds.add(config.excludeGroupId);
    }
    return { ...pattern, config };
  });

  const groups = await prisma.tenantTermGroup.findMany({
    where: { tenantId, id: { in: Array.from(groupIds) } },
    include: {
      members: {
        include: { term: true },
        where: { term: { enabled: true } },
      },
    },
  });

  const groupMap = new Map(groups.map((group) => [
    group.id,
    group.members.map((member) => member.term.text),
  ]));

  return parsed.map((pattern) => ({
    ...pattern,
    groupMap,
  }));
}

export {
  computePatternsSnapshot,
  isSnapshotStale,
  loadTenantPatternData,
  matchTenantPatterns,
};
