import crypto from "crypto";
import {
  buildContext,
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

function createBaseHit({ type, termMain, span, snippet, explain, location }) {
  const hit = {
    type,
    level: null,
    field: location?.field ?? null,
    termMain,
    span: span || undefined,
    snippet: snippet || undefined,
    explain: explain || undefined,
    location,
  };
  return hit;
}

function pushHit(result, hit) {
  result.hits.push(hit);
  incrementSummary(result.jobSummary, { type: hit.type, level: hit.level });
}

function scanSingleTerms({ result, segments, terms }) {
  if (!terms.length) return;
  const compiledTerms = terms.map((t) => ({
    term: t.term,
    category: t.category,
    regex: buildVariantRegex(t.term),
  }));

  segments.forEach((segment) => {
    const text = segment.text;
    if (!text) return;

    compiledTerms.forEach((item) => {
      item.regex.lastIndex = 0;
      let match = item.regex.exec(text);
      while (match) {
        const matchText = match[0];
        const snippet = buildContext(text, match.index, matchText.length);
        const explain = {
          evidence: {
            kind: "VARIANT_REGEX",
            category: item.category,
            matchedText: matchText,
          },
          segmentIndex: segment.segmentIndex,
        };
        const hit = createBaseHit({
          type: SCAN_HIT_TYPE.SINGLE,
          termMain: item.term,
          span: { start: match.index, end: match.index + matchText.length },
          snippet,
          explain,
          location: {
            source: segment.source,
            field: segment.field,
            chapter: segment.chapter,
            page: segment.page,
            paragraph: segment.paragraph,
          },
        });
        if (matchText.toLowerCase() !== String(item.term).toLowerCase()) {
          hit.termCompanions = [matchText];
        }
        pushHit(result, hit);
        match = item.regex.exec(text);
      }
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
  const terms = Array.isArray(snapshot.terms) ? snapshot.terms : [];

  if (normalizedProvider === SCAN_PROVIDER.PLATFORM) {
    scanPlatformMatrix({ result, segments: normalizedSegments, matrixGroups });
  } else {
    const mode = options.mode || "auto";
    const useMatrix = mode === "matrix" || (mode === "auto" && matrixGroups.length > 0);
    if (useMatrix) {
      scanMatrixPatterns({ result, segments: normalizedSegments, matrixGroups });
    } else {
      scanSingleTerms({ result, segments: normalizedSegments, terms });
    }
  }

  result.jobSummary.meta = {
    ...(result.jobSummary.meta || {}),
    tenantId: tenantId ?? null,
    mode: options.mode || "auto",
  };

  return result;
}
