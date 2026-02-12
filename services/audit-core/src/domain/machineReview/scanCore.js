import crypto from "crypto";
import {
  buildContext,
  buildMatrixRegex,
  buildMatrixPatterns,
  buildVariantRegex,
} from "./rules.js";
import {
  SCAN_HIT_TYPE,
  SCAN_LEVEL,
  SCAN_PROVIDER,
  createEmptyScanResult,
  incrementSummary,
} from "./dto.js";

// Field normalization rules are documented at:
// services/audit-core/docs/machine-review-fields.md
const FIELD_ALIAS_MAP = new Map([
  ["title", "title"],
  ["book_title", "title"],
  ["summary", "summary_content"],
  ["summary_content", "summary_content"],
  ["content_summary", "summary_content"],
  ["summarycontent", "summary_content"],
  ["summary_author", "author_bio"],
  ["author_intro", "author_bio"],
  ["author_bio", "author_bio"],
  ["publisher", "publisher"],
  ["author", "author"],
  ["keywords", "keywords"],
]);

export function normalizeFieldName(field) {
  if (field == null) return null;
  const raw = String(field).trim();
  if (!raw) return null;
  const key = raw.toLowerCase();
  const mapped = FIELD_ALIAS_MAP.get(key);
  if (mapped) return mapped;
  const safeKey = key.replace(/[^a-z0-9_:-]+/g, "_").replace(/^_+|_+$/g, "");
  if (!safeKey) return "unknown";
  return `custom:${safeKey}`;
}

function normalizeSegments(segments, { includeEmpty = false } = {}) {
  if (!Array.isArray(segments)) return [];
  const normalized = segments.map((segment, segmentIndex) => ({
    segmentIndex,
    source: String(segment?.source || "TEXT").toUpperCase(),
    field: normalizeFieldName(segment?.field),
    text: String(segment?.text || ""),
    chapter: segment?.chapter ? String(segment.chapter) : null,
    page: segment?.page ? String(segment.page) : null,
    paragraph: segment?.paragraph ? String(segment.paragraph) : null,
  }));
  if (includeEmpty) return normalized;
  return normalized.filter((segment) => segment.text);
}

export function stableStringify(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  const keys = Object.keys(value).sort();
  const entries = keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`);
  return `{${entries.join(",")}}`;
}

export function hashNormalizedSegments(segments) {
  const payload = stableStringify(segments);
  const hash = crypto.createHash("sha256").update(payload).digest("hex");
  return hash.slice(0, 32);
}

export function createIdempotencyKey({ tenantId, taskId, provider, configVersion, segmentsHash }) {
  const safeTenantId = tenantId ?? "tenant:null";
  const safeTaskId = taskId ?? "task:null";
  const safeProvider = provider ?? "provider:unknown";
  const safeConfigVersion = configVersion ?? "config:null";
  return `${safeTenantId}:${safeTaskId}:${safeProvider}:${safeConfigVersion}:${segmentsHash}`;
}

// NOTE: span/highlights coordinates are relative to segmentText (full segment content).
function createBaseHit({ type, termMain, span, snippet, explain, location, segmentText }) {
  const hit = {
    type,
    level: null,
    field: location?.field ?? null,
    termMain,
    span: span || undefined,
    snippet: snippet || undefined,
    segmentText: segmentText || undefined,
    explain: explain || undefined,
    location,
  };
  return hit;
}

function pushHit(result, hit) {
  result.hits.push(hit);
  incrementSummary(result.jobSummary, { type: hit.type, level: hit.level });
}


function escapeRegexLiteral(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildWordRegex(candidate) {
  return new RegExp(`(^|[^\\p{L}\\p{N}_])(${escapeRegexLiteral(candidate)})(?=$|[^\\p{L}\\p{N}_])`, "giu");
}

function buildPhraseRegex(candidate) {
  return new RegExp(escapeRegexLiteral(candidate), "gi");
}

function scanSingleTerms({ result, segments, terms, options = {} }) {
  if (!terms.length) return;
  const compiledTerms = terms.flatMap((t) => {
    const primary = String(t.term || "").trim();
    const aliases = Array.isArray(t.aliases) ? t.aliases : [];
    const variants = Array.isArray(t.variants) ? t.variants : [];
    const synonyms = Array.isArray(t.synonyms) ? t.synonyms : [];
    const buckets = [
      { list: [primary], matchedBy: "PRIMARY" },
      { list: aliases, matchedBy: "ALIAS" },
      { list: variants, matchedBy: "VARIANT" },
      { list: synonyms, matchedBy: "SYNONYM" },
    ];
    const seen = new Set();
    const rows = [];
    buckets.forEach(({ list, matchedBy }) => {
      list.forEach((raw) => {
        const candidate = String(raw || "").trim();
        if (!candidate) return;
        const key = candidate.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        rows.push({
          term: primary,
          candidate,
          matchedBy,
          dimension: t.dimension || null,
          reasonCode: t.reasonCode || null,
          level: t.level || null,
          matchMode: String(t.matchMode || "WORD").toUpperCase(),
          regex: buildVariantRegex(candidate, { enableGapTolerance: options.enablePunctGapFold !== true }),
        });
      });
    });
    return rows;
  });

  segments.forEach((segment) => {
    const text = segment.text;
    if (!text) return;

    compiledTerms.forEach((item) => {
      const mode = String(item.matchMode || "WORD").toUpperCase();
      const matcher = mode === "PHRASE"
        ? buildPhraseRegex(item.candidate)
        : item.regex;
      matcher.lastIndex = 0;
      let match = matcher.exec(text);
      while (match) {
        const matchText = match[0];
        const startOffset = match.index;
        const snippet = buildContext(text, startOffset, matchText.length);
        const explain = {
          evidence: {
            kind: mode === "WORD" ? "WORD_MATCH" : mode === "PHRASE" ? "PHRASE_MATCH" : "VARIANT_REGEX",
            dimension: item.dimension || null,
            reasonCode: item.reasonCode || null,
            matchedText: matchText,
            matchedBy: item.matchedBy,
            matchedCanonical: item.term,
            evidencePositions: [{ start: startOffset, end: startOffset + matchText.length }],
          },
          matchMode: mode,
          segmentIndex: segment.segmentIndex,
        };
        const hit = createBaseHit({
          type: SCAN_HIT_TYPE.SINGLE,
          termMain: item.term,
          span: { start: startOffset, end: startOffset + matchText.length },
          snippet,
          segmentText: text,
          explain,
          location: {
            source: segment.source,
            field: segment.field,
            chapter: segment.chapter,
            page: segment.page,
            paragraph: segment.paragraph,
          },
        });
        hit.level = item.level;
        if (matchText.toLowerCase() !== String(item.term).toLowerCase()) {
          hit.termCompanions = [matchText];
        }
        pushHit(result, hit);
        match = matcher.exec(text);
      }
    });
  });
}


function distanceBetween(a, b) {
  if (!a || !b) return Number.POSITIVE_INFINITY;
  if (a.end <= b.start) return Math.max(0, b.start - a.end);
  if (b.end <= a.start) return Math.max(0, a.start - b.end);
  return 0;
}

function buildSpan(a, b) {
  return {
    start: Math.min(a.start, b.start),
    end: Math.max(a.end, b.end),
  };
}

function scanCooccurrences({ result, segments, cooccurrences }) {
  if (!cooccurrences.length) return;
  const compiled = cooccurrences.flatMap((rule) => {
    if (!rule?.enabled) return [];
    if (!rule?.anchor || !Array.isArray(rule?.companions) || rule.companions.length === 0) {
      return [];
    }
    const slop = Number.isFinite(Number(rule.slop)) ? Number(rule.slop) : 60;
    return rule.companions.map((companion) => ({
      anchor: String(rule.anchor),
      companion: String(companion),
      slop,
      level: rule.level || null,
      matchMode: String(rule.matchMode || "UNORDERED_DISTANCE").toUpperCase(),
      order: String(rule.order || "ANY").toUpperCase(),
      regexes: buildMatrixRegex(String(rule.anchor), String(companion), slop),
    }));
  });

  segments.forEach((segment) => {
    const text = segment.text;
    if (!text) return;

    compiled.forEach((pattern) => {
      const anchorHits = findOccurrences(text, pattern.anchor);
      const companionHits = findOccurrences(text, pattern.companion);
      if (!anchorHits.length || !companionHits.length) return;

      anchorHits.forEach((anchorHit) => {
        companionHits.forEach((companionHit) => {
          const gap = distanceBetween(anchorHit, companionHit);
          if (gap > pattern.slop) return;
          const ordered = pattern.matchMode === "ORDERED_DISTANCE" || pattern.order === "ORDERED";
          if (ordered && anchorHit.start > companionHit.start) return;
          const span = buildSpan(anchorHit, companionHit);
          const snippet = buildContext(text, span.start, span.end - span.start, 20);
          const explain = {
            slop: pattern.slop,
            segmentIndex: segment.segmentIndex,
            matchMode: pattern.matchMode,
            evidence: {
              anchor: pattern.anchor,
              companion: pattern.companion,
              gap,
              evidencePositions: [
                { term: pattern.anchor, start: anchorHit.start, end: anchorHit.end },
                { term: pattern.companion, start: companionHit.start, end: companionHit.end },
              ],
            },
          };
          const hit = createBaseHit({
            type: SCAN_HIT_TYPE.COMPOSITE,
            termMain: pattern.anchor,
            span,
            snippet,
            segmentText: text,
            explain,
            location: {
              source: segment.source,
              field: segment.field,
              chapter: segment.chapter,
              page: segment.page,
              paragraph: segment.paragraph,
            },
          });
          hit.level = pattern.level;
          hit.termCompanions = [pattern.companion];
          pushHit(result, hit);
        });
      });
    });
  });
}

function scanMatrixPatterns({ result, segments, matrixGroups }) {
  if (!matrixGroups.length) return;
  const matrixPatterns = buildMatrixPatterns(matrixGroups);
  if (!matrixPatterns.length) return;

  segments.forEach((segment) => {
    const text = segment.text;
    if (!text) return;

    matrixPatterns.forEach((pattern) => {
      pattern.regexes.forEach((regex) => {
        regex.lastIndex = 0;
        let match = regex.exec(text);
        while (match) {
          const matchText = match[0];
          const snippet = buildContext(text, match.index, matchText.length);
          const explain = {
            ruleId: String(pattern.groupId ?? ""),
            ruleName: pattern.groupName,
            slop: pattern.slop,
            segmentIndex: segment.segmentIndex,
            evidence: {
              anchor: pattern.anchor,
              context: pattern.context,
              matchedText: matchText,
            },
          };
          const hit = createBaseHit({
            type: SCAN_HIT_TYPE.COMPOSITE,
            termMain: pattern.anchor,
            span: { start: match.index, end: match.index + matchText.length },
            snippet,
            segmentText: text,
            explain,
            location: {
              source: segment.source,
              field: segment.field,
              chapter: segment.chapter,
              page: segment.page,
              paragraph: segment.paragraph,
            },
          });
          hit.termCompanions = [pattern.context];
          pushHit(result, hit);
          match = regex.exec(text);
        }
      });
    });
  });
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

function scanPlatformMatrix({ result, segments, matrixGroups }) {
  if (!matrixGroups.length) return;

  segments.forEach((segment) => {
    const text = segment.text;
    if (!text) return;

    matrixGroups.forEach((group) => {
      if (!group.enabled) return;
      const ruleEnabled = group.rule ? group.rule.enabled !== false : true;
      if (!ruleEnabled) return;
      if (!group.anchors?.length || !group.contexts?.length) return;
      const slop = Number.isFinite(Number(group.rule?.slop)) ? Number(group.rule.slop) : 0;

      group.anchors.forEach((anchor) => {
        const anchorTerm = String(anchor.term || "").trim();
        if (!anchorTerm) return;
        const anchorHits = findOccurrences(text, anchorTerm).map((hit) => ({
          ...hit,
          term: anchorTerm,
        }));

        group.contexts.forEach((context) => {
          const contextTerm = String(context.term || "").trim();
          if (!contextTerm) return;
          const contextHits = findOccurrences(text, contextTerm).map((hit) => ({
            ...hit,
            term: contextTerm,
          }));

          anchorHits.forEach((anchorHit) => {
            contextHits.forEach((contextHit) => {
              const gap = Math.abs(anchorHit.start - contextHit.start);
              if (gap > slop) return;
              const offsetStart = Math.min(anchorHit.start, contextHit.start);
              const offsetEnd = Math.max(anchorHit.end, contextHit.end);
              const explain = {
                ruleId: String(group.id ?? ""),
                ruleName: group.name,
                slop,
                segmentIndex: segment.segmentIndex,
                highlights: [
                  { term: anchorHit.term, start: anchorHit.start, end: anchorHit.end },
                  { term: contextHit.term, start: contextHit.start, end: contextHit.end },
                ],
                evidence: {
                  origin: "PLATFORM",
                },
              };
              const snippet = buildContext(text, offsetStart, offsetEnd - offsetStart);
              const hit = createBaseHit({
                type: SCAN_HIT_TYPE.COMPOSITE,
                termMain: anchorHit.term,
                span: { start: offsetStart, end: offsetEnd },
                snippet,
                segmentText: text,
                explain,
                location: {
                  source: segment.source,
                  field: segment.field,
                  chapter: segment.chapter,
                  page: segment.page,
                  paragraph: segment.paragraph,
                },
              });
              hit.termCompanions = [contextHit.term];
              hit.level = SCAN_LEVEL.MEDIUM;
              pushHit(result, hit);
            });
          });
        });
      });
    });
  });
}

export function scanMachineReview({
  tenantId = null,
  provider,
  segments,
  rulesSnapshot,
  options = {},
}) {
  const normalizedProvider = provider === SCAN_PROVIDER.PLATFORM ? SCAN_PROVIDER.PLATFORM : SCAN_PROVIDER.LOCAL;
  const result = createEmptyScanResult({
    provider: normalizedProvider,
    configVersion: rulesSnapshot?.configVersion ?? null,
    meta: rulesSnapshot?.meta ?? null,
  });

  const normalizedSegments = normalizeSegments(segments, {
    includeEmpty: options.includeEmptySegments === true,
  });

  const snapshot = rulesSnapshot || {};
  const matrixGroups = Array.isArray(snapshot.matrixGroups) ? snapshot.matrixGroups : [];
  const cooccurrences = Array.isArray(snapshot.cooccurrences) ? snapshot.cooccurrences : [];
  const terms = Array.isArray(snapshot.terms) ? snapshot.terms : [];

  if (normalizedProvider === SCAN_PROVIDER.PLATFORM) {
    scanPlatformMatrix({ result, segments: normalizedSegments, matrixGroups });
    if (cooccurrences.length > 0 || terms.length > 0) {
      scanCooccurrences({ result, segments: normalizedSegments, cooccurrences });
      scanSingleTerms({ result, segments: normalizedSegments, terms, options });
    }
  } else {
    const mode = options.mode || "auto";
    const useMatrix = mode === "matrix" || (mode === "auto" && matrixGroups.length > 0);
    if (useMatrix) {
      scanMatrixPatterns({ result, segments: normalizedSegments, matrixGroups });
    } else {
      scanCooccurrences({ result, segments: normalizedSegments, cooccurrences });
      scanSingleTerms({ result, segments: normalizedSegments, terms, options });
    }
  }

  result.jobSummary.meta = {
    ...(result.jobSummary.meta || {}),
    tenantId: tenantId ?? null,
    mode: options.mode || "auto",
  };

  return result;
}
