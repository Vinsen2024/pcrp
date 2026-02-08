function normalizeSegments(segments) {
  if (!Array.isArray(segments)) return [];
  return segments
    .map((segment) => ({
      source: String(segment?.source || "TEXT").toUpperCase(),
      text: String(segment?.text || ""),
      chapter: segment?.chapter ? String(segment.chapter) : null,
      page: segment?.page ? String(segment.page) : null,
      paragraph: segment?.paragraph ? String(segment.paragraph) : null,
    }))
    .filter((segment) => segment.text);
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

function buildMatrixFindings({ groups, segments }) {
  const findings = [];
  const summary = { totalHits: 0, categories: {} };

  segments.forEach((segment, segmentIndex) => {
    const text = segment.text;
    if (!text) return;

    groups.forEach((group) => {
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
              const evidence = {
                origin: "PLATFORM",
                ruleId: group.id,
                ruleName: group.name,
                score: null,
                slop,
                segmentIndex,
                segmentSource: segment.source,
                highlights: [
                  { term: anchorHit.term, start: anchorHit.start, end: anchorHit.end },
                  { term: contextHit.term, start: contextHit.start, end: contextHit.end },
                ],
              };

              findings.push({
                source: segment.source,
                dimension: group.name,
                term: anchorHit.term,
                variant: contextHit.term,
                context: JSON.stringify(evidence),
                chapter: segment.chapter,
                page: segment.page,
                paragraph: segment.paragraph,
                offsetStart,
                offsetEnd,
              });

              summary.totalHits += 1;
              summary.categories[group.name] = (summary.categories[group.name] || 0) + 1;
            });
          });
        });
      });
    });
  });

  return { findings, summary };
}

function buildSignals({ findings, isbn }) {
  return findings.map((finding) => ({
    isbn,
    recordId: null,
    dimension: "SENSITIVE_MATRIX",
    evidence: {
      origin: "PLATFORM",
      term: finding.term,
      dimension: finding.dimension,
      contextTerm: finding.variant,
      context: finding.context,
      chapter: finding.chapter,
      page: finding.page,
      paragraph: finding.paragraph,
      offsetStart: finding.offsetStart,
      offsetEnd: finding.offsetEnd,
    },
    source: "machine",
  }));
}

async function resolveActiveVersion(deps, tenantCode) {
  const assignment = tenantCode
    ? await deps.platformMatrixRepo.findAssignmentWithPublish({ tenantId: tenantCode })
    : null;
  const publish = assignment?.publish || await deps.platformMatrixRepo.findActivePublish();
  if (!publish) return null;

  return {
    publishId: publish.id,
    version: publish.version,
    ruleVersion: `platform-${publish.version}`,
    publishedAt: publish.publishedAt ?? publish.createdAt,
    distributedAt: assignment?.createdAt ?? null,
  };
}

async function loadPlatformMatrixGroups(deps, tenantCode) {
  const activeVersion = await resolveActiveVersion(deps, tenantCode);
  if (!activeVersion) return { groups: [], activeVersion: null };

  const groups = await deps.platformMatrixRepo.listEnabledGroupsWithAnchorsContextsRules();
  return { groups, activeVersion };
}

export async function testPlatformMachineReview({ deps, req }) {
  const { segments } = req.body || {};
  const normalizedSegments = normalizeSegments(segments);
  if (normalizedSegments.length === 0) {
    return { status: 400, body: { error: "segments are required" } };
  }

  const tenantCode = String(req.user?.tenantCode || "");
  const { groups, activeVersion } = await loadPlatformMatrixGroups(deps, tenantCode);
  if (!groups.length) {
    return { status: 200, body: { ok: true, data: { signals: [], findings: [], ruleVersion: null } } };
  }

  const { findings } = buildMatrixFindings({ groups, segments: normalizedSegments });
  const signals = buildSignals({ findings, isbn: "" });

  return {
    status: 200,
    body: { ok: true, data: { findings, signals, ruleVersion: activeVersion?.ruleVersion ?? null } },
  };
}
