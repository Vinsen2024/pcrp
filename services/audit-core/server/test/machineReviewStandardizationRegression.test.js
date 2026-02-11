import assert from "node:assert/strict";
import test from "node:test";
import {
  createIdempotencyKey,
  hashNormalizedSegments,
  normalizeFieldName,
} from "../../src/domain/machineReview/scanCore.js";
import {
  standardizeSegments,
  standardizeText,
} from "../../src/domain/text/standardizeText.js";
import {
  __getHansConverterMode,
  __setHansConverterForTest,
  __resetHansConverterForTest,
  getHansEngineLabel,
  hansToSimplified,
} from "../../src/domain/text/hansConvert.js";
import { buildNormalizationJsonFromHit } from "../../src/domain/machineReview/normalizationSchema.js";
import { buildVariantRegex } from "../../src/domain/machineReview/rules.js";
import { scanMachineReview as scanCore } from "../../src/domain/machineReview/scanCore.js";
import { getMachineReviewFindingDetail } from "../../src/application/use-cases/machineReview/getMachineReviewFindingDetail.js";
import { resolveSensitiveLibrarySnapshot } from "../../src/application/use-cases/machineReview/sensitiveLibrarySnapshot.js";
import { detectListByIsbn } from "../../src/domain/machineReview/detectors/detectListByIsbn.js";
import { detectThemesFromMetadata } from "../../src/domain/machineReview/detectors/detectThemesFromMetadata.js";

function normalizeSegmentsForIdempotency(segments) {
  return (Array.isArray(segments) ? segments : []).map((segment) => ({
    field: normalizeFieldName(segment?.field),
    source: String(segment?.source || "TEXT").toUpperCase(),
    text: String(segment?.text || ""),
    chapter: segment?.chapter == null ? null : String(segment.chapter),
    page: segment?.page == null ? null : String(segment.page),
    paragraph: segment?.paragraph == null ? null : String(segment.paragraph),
  }));
}

test("standardizeText trims and collapses whitespace", () => {
  assert.equal(standardizeText("  A\n\t B   C  "), "A B C");
  assert.equal(standardizeText("  ABC  ", { lowercase: true }), "abc");
});

test("A1 removes zero-width/control chars and normalizes newline", () => {
  const input = "\uFEFFa\u200Bb\u0007c\r\nd\r\te\n";
  const standardized = standardizeText(input);
  assert.equal(standardized, "abc d e");
});

test("A2 NFKC converts full-width text when enabled", () => {
  assert.equal(standardizeText("ＡＢＣ１２３"), "ＡＢＣ１２３");
  assert.equal(standardizeText("ＡＢＣ１２３", { enableNFKC: true }), "ABC123");
});


test("hans converter uses external mode when converter is available", () => {
  __resetHansConverterForTest();
  __setHansConverterForTest((input) => String(input).replaceAll("繁體", "繁体"));
  const out = hansToSimplified("繁體");
  assert.equal(out, "繁体");
  assert.equal(__getHansConverterMode(), "external");
  __resetHansConverterForTest();
});

test("hans converter falls back when external converter throws", () => {
  __resetHansConverterForTest();
  __setHansConverterForTest(() => {
    throw new Error("boom");
  });
  const out = hansToSimplified("繁體");
  assert.equal(out, "繁体");
  assert.equal(__getHansConverterMode(), "fallback");
  __resetHansConverterForTest();
});

test("getHansEngineLabel maps runtime mode", () => {
  __resetHansConverterForTest();
  __setHansConverterForTest((input) => String(input));
  hansToSimplified("繁體");
  assert.equal(getHansEngineLabel(), "opencc-js");

  __setHansConverterForTest(() => {
    throw new Error("boom");
  });
  hansToSimplified("繁體");
  assert.equal(getHansEngineLabel(), "fallback");
  __resetHansConverterForTest();
});

test("A3 Hans conversion runs only when enabled", () => {
  assert.equal(standardizeText("繁體"), "繁體");
  assert.equal(standardizeText("繁體", { enableHans: true }), "繁体");
  assert.equal(standardizeText("電腦", { enableHans: true }), "电脑");
  assert.equal(standardizeText("軟體", { enableHans: true }), "软件");
  assert.equal(standardizeText("檔案", { enableHans: true }), "档案");
  assert.equal(standardizeText("網路", { enableHans: true }), "网络");
  assert.equal(standardizeText("電腦軟體與網路檔案", { enableHans: true }), "电脑软件与网络档案");
});

test("standardizeSegments returns cloned items and preserves segmentIndex", () => {
  const raw = [{ source: "text", text: "  foo\n bar  ", segmentIndex: 7, page: "  12  " }];
  const standardized = standardizeSegments(raw);

  assert.notEqual(standardized[0], raw[0]);
  assert.equal(standardized[0].segmentIndex, 7);
  assert.equal(standardized[0].source, "TEXT");
  assert.equal(standardized[0].text, "foo bar");
  assert.equal(standardized[0].page, "12");
});

test("variant hit fills normalization with matchedText and VARIANT source", () => {
  const hit = {
    termMain: "炸药",
    termCompanions: ["炸 药"],
    location: { value: "炸 药" },
    explain: { ruleId: "R1", ruleName: "variant-rule", ruleType: null },
  };
  const normalization = buildNormalizationJsonFromHit(hit);

  assert.equal(normalization.canonical, "炸药");
  assert.equal(normalization.matchedText, "炸 药");
  assert.equal(normalization.matchSource, "VARIANT");
  assert.equal(normalization.strategyVersion, "norm-v1");
  assert.equal(normalization.hit.ruleEvidence.ruleTrack, "ELEMENT_BASED");
  assert.equal(normalization.hit.ruleEvidence.relation, "NONE");
});

test("metadata alias hit keeps matchedBy and matchSource", () => {
  const hit = {
    termMain: "人民出版社",
    explain: {
      matchedBy: "ALIAS",
      ruleId: "ENTITY_1",
      ruleName: "publisher",
      ruleType: "ENTITY",
    },
    location: { value: "人民 出版社" },
  };
  const normalization = buildNormalizationJsonFromHit(hit);

  assert.equal(normalization.matchedBy, "ALIAS");
  assert.equal(normalization.matchSource, "ALIAS");
  assert.deepEqual(normalization.standardizeFlags, { nfkc: false, hans: false, gapfold: false });
});

test("strategyVersion appends nfkc/hans flags", () => {
  __resetHansConverterForTest();
  __setHansConverterForTest((input) => String(input).replaceAll("繁體", "繁体").replaceAll("電腦", "电脑"));
  const hit = { termMain: "foo", explain: {} };
  assert.equal(buildNormalizationJsonFromHit(hit).strategyVersion, "norm-v1");
  assert.equal(buildNormalizationJsonFromHit(hit, { enableNFKC: true }).strategyVersion, "norm-v1+nfkc");
  assert.equal(buildNormalizationJsonFromHit(hit, { enableHans: true }).strategyVersion, "norm-v1+hans");
  assert.equal(
    buildNormalizationJsonFromHit(hit, { enableNFKC: true, enableHans: true }).strategyVersion,
    "norm-v1+nfkc+hans"
  );
  const withGap = buildNormalizationJsonFromHit(hit, { enableNFKC: true, enablePunctGapFold: true });
  assert.equal(withGap.strategyVersion, "norm-v1+nfkc+gapfold");

  const withHans = buildNormalizationJsonFromHit({ ...hit, explain: { evidence: { matchedText: "繁體-電腦" } } }, { enableHans: true, enablePunctGapFold: true });
  assert.equal(withHans.strategyVersion, "norm-v1+hans+gapfold");
  assert.equal(withHans.standardizeFlags.hans, true);
  assert.equal(withHans.standardizedTextSample, "繁体电脑");
  assert.equal(withHans.hansEngine, "opencc-js");

  __setHansConverterForTest(() => {
    throw new Error("boom");
  });
  const withFallback = buildNormalizationJsonFromHit(
    { ...hit, explain: { evidence: { matchedText: "繁體" } } },
    { enableHans: true }
  );
  assert.equal(withFallback.hansEngine, "fallback");

  const hansOff = buildNormalizationJsonFromHit(hit, { enableNFKC: true });
  assert.equal(hansOff.hansEngine, null);

  __resetHansConverterForTest();
});

test("resolveSensitiveLibrarySnapshot normalizes TERM/ENTITY/THEME with unified element fields", async () => {
  const deps = {
    sensitiveLibraryRepo: {
      async findActivePublishedRelease() {
        return {
          configVersion: "v-elements-1",
          terms: [{ id: 1, term: "炸药", language: "zh-Hans", aliases: ["炸 藥"], variants: ["炸-药"], synonyms: ["爆炸物"], enabled: true }],
          cooccurrences: [{ id: 2, anchor: "炸药", companions: ["制作"], enabled: true }],
          entities: [{ id: 3, type: "PUBLISHER", name: "人民出版社", aliases: ["人民 社"], enabled: true }],
          themes: [{ id: 4, code: "T-A", name: "危险主题", aliases: ["危險主題"], variants: ["危险-主题"], synonyms: ["高危主题"], enabled: true }],
          lists: { groups: [], items: [] },
          publishedAt: new Date("2026-01-01T00:00:00.000Z"),
        };
      },
    },
  };

  const snapshot = await resolveSensitiveLibrarySnapshot(deps, 1);
  assert.equal(snapshot.terms[0].elementKind, "TERM");
  assert.equal(snapshot.terms[0].canonical, "炸药");
  assert.equal(Array.isArray(snapshot.terms[0].aliases), true);
  assert.deepEqual(snapshot.terms[0].aliases, ["炸 藥"]);
  assert.deepEqual(snapshot.terms[0].variants, ["炸-药"]);
  assert.deepEqual(snapshot.terms[0].synonyms, ["爆炸物"]);
  assert.equal(snapshot.terms[0].variantGenerated, true);
  assert.equal(Array.isArray(snapshot.terms[0].synonyms), true);

  assert.equal(snapshot.entities[0].elementKind, "ENTITY");
  assert.equal(snapshot.entities[0].canonical, "人民出版社");
  assert.deepEqual(snapshot.entities[0].aliases, ["人民 社"]);
  assert.equal(Array.isArray(snapshot.entities[0].synonyms), true);

  assert.equal(snapshot.themes[0].elementKind, "THEME");
  assert.equal(snapshot.themes[0].canonical, "危险主题");
  assert.deepEqual(snapshot.themes[0].aliases, ["危險主題"]);
  assert.deepEqual(snapshot.themes[0].variants, ["危险-主题"]);
  assert.deepEqual(snapshot.themes[0].synonyms, ["高危主题"]);
  assert.equal(Array.isArray(snapshot.themes[0].synonyms), true);
});

test("scanCore single-term matching covers term aliases/variants/synonyms", () => {
  const result = scanCore({
    provider: "LOCAL",
    segments: [
      { source: "TEXT", field: "title", text: "这本书涉及爆炸物处理" },
    ],
    rulesSnapshot: {
      configVersion: "v1",
      terms: [
        {
          term: "炸药",
          aliases: ["炸 藥"],
          variants: ["炸-药"],
          synonyms: ["爆炸物"],
          level: "HIGH",
          dimension: "DANGEROUS",
        },
      ],
      cooccurrences: [],
      matrixGroups: [],
    },
  });

  assert.equal(result.hits.length >= 1, true);
  const first = result.hits[0];
  assert.equal(first.termMain, "炸药");
  assert.equal(first.explain?.evidence?.matchedBy, "SYNONYM");
  assert.equal(first.explain?.evidence?.matchedCanonical, "炸药");
});

test("detectThemesFromMetadata covers theme aliases/variants/synonyms", () => {
  const snapshot = {
    configVersion: "v-theme-1",
    themes: [
      {
        id: 9,
        code: "T-DANGER",
        name: "危险主题",
        aliases: ["危險主題"],
        variants: ["危险-主题"],
        synonyms: ["高危主题"],
        level: "HIGH",
      },
    ],
  };

  const fromAlias = detectThemesFromMetadata({
    metadata: { themes: [{ name: "危險主題" }] },
    snapshot,
  });
  assert.equal(fromAlias.length, 1);
  assert.equal(fromAlias[0].explain?.matchedBy, "ALIAS");

  const fromVariant = detectThemesFromMetadata({
    metadata: { themes: [{ name: "危险-主题" }] },
    snapshot,
  });
  assert.equal(fromVariant.length, 1);
  assert.equal(fromVariant[0].explain?.matchedBy, "VARIANT");

  const fromSynonym = detectThemesFromMetadata({
    metadata: { themes: [{ name: "高危主题" }] },
    snapshot,
  });
  assert.equal(fromSynonym.length, 1);
  assert.equal(fromSynonym[0].explain?.matchedBy, "SYNONYM");
});

test("buildNormalizationJsonFromHit adds hit.match explanation fields without changing legacy values", () => {
  const hit = {
    type: "SINGLE",
    termMain: "炸药",
    termCompanions: ["炸 药"],
    explain: {
      evidence: { matchedText: "炸 药", language: "zh-Hans" },
    },
  };

  const normalization = buildNormalizationJsonFromHit(hit);
  assert.equal(normalization.matchSource, "VARIANT");
  assert.equal(normalization.matchedText, "炸 药");
  assert.equal(normalization.canonical, "炸药");

  assert.equal(normalization.hit.match.matchKind, "VARIANT");
  assert.equal(normalization.hit.match.matchedText, "炸 药");
  assert.equal(normalization.hit.match.canonical, "炸药");
  assert.equal(normalization.hit.match.language, "zh-Hans");
});


test("getMachineReviewFindingDetail is compatible with historical null normalizationJson", async () => {
  const deps = {
    machineReviewFindingRepo: {
      async findById() {
        return {
          id: 1,
          jobId: 2,
          taskId: 3,
          source: "TEXT",
          field: null,
          dimension: "SENSITIVE",
          term: "foo",
          variant: null,
          context: null,
          chapter: null,
          page: null,
          paragraph: null,
          offsetStart: null,
          offsetEnd: null,
          normalizationJson: null,
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
        };
      },
    },
  };

  const result = await getMachineReviewFindingDetail({
    deps,
    req: { params: { id: "1" } },
  });

  assert.equal(result.item.normalizationJson, null);
});



test("getMachineReviewFindingDetail prefers normalizationJson.hit over legacy explain fields", async () => {
  const deps = {
    machineReviewFindingRepo: {
      async findById() {
        return {
          id: 2,
          jobId: 3,
          taskId: 4,
          source: "METADATA",
          field: "isbn",
          dimension: "LIST",
          term: "9780000000001",
          variant: null,
          context: "legacy-context-should-not-win",
          chapter: "legacy-chapter",
          page: "legacy-page",
          paragraph: "legacy-paragraph",
          offsetStart: 1,
          offsetEnd: 2,
          normalizationJson: {
            hit: {
              locator: {
                span: null,
                offset: { startOffset: 100, endOffset: 120 },
                snippet: "metadata snippet",
                location: {
                  chapter: null,
                  page: null,
                  paragraph: null,
                },
              },
              listEvidence: {
                authoritativeRule: true,
                listType: "WHITELIST",
                effect: "EXEMPT",
                matchKey: "9780000000001",
                source: "metadata",
                listId: 7,
                groupId: 7,
                itemId: 9,
              },
              ruleEvidence: {
                ruleId: "list:7:9",
                ruleType: "LIST",
                ruleTrack: "AUTHORITATIVE_METADATA",
                listType: "WHITELIST",
                decisionSemantic: "EXEMPT",
                matchKey: "9780000000001",
                source: "METADATA",
              },
            },
          },
          ruleId: "list:7:9",
          ruleType: "LIST",
          rulesetHash: "a".repeat(64),
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          job: {
            id: 3,
            effectiveAt: new Date("2026-01-01T00:00:00.000Z"),
            rulesetHash: "a".repeat(64),
          },
        };
      },
    },
  };

  const result = await getMachineReviewFindingDetail({
    deps,
    req: { params: { id: "2" } },
  });

  assert.equal(result.item.offsetStart, 100);
  assert.equal(result.item.offsetEnd, 120);
  const parsedContext = JSON.parse(result.item.context);
  assert.equal(parsedContext.authoritativeRule, true);
  assert.equal(parsedContext.listType, "WHITELIST");
  assert.equal(parsedContext.decisionSemantic, "EXEMPT");
  assert.equal(parsedContext.matchKey, "9780000000001");
  assert.equal(parsedContext.ruleEvidence?.ruleTrack, "AUTHORITATIVE_METADATA");
});

test("getMachineReviewFindingDetail falls back to legacy explain fields when normalizationJson.hit missing", async () => {
  const deps = {
    machineReviewFindingRepo: {
      async findById() {
        return {
          id: 5,
          jobId: 6,
          taskId: 7,
          source: "TEXT",
          field: "summary_content",
          dimension: "SENSITIVE",
          term: "foo",
          variant: "bar",
          context: "legacy-context-ok",
          chapter: "legacy-chapter",
          page: "legacy-page",
          paragraph: "legacy-paragraph",
          offsetStart: 11,
          offsetEnd: 15,
          normalizationJson: { matchSource: "PRIMARY" },
          ruleId: "term:foo",
          ruleType: "TERM",
          rulesetHash: null,
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          job: null,
        };
      },
    },
  };

  const result = await getMachineReviewFindingDetail({
    deps,
    req: { params: { id: "5" } },
  });

  assert.equal(result.item.context, "legacy-context-ok");
  assert.equal(result.item.chapter, "legacy-chapter");
  assert.equal(result.item.page, "legacy-page");
  assert.equal(result.item.paragraph, "legacy-paragraph");
  assert.equal(result.item.offsetStart, 11);
  assert.equal(result.item.offsetEnd, 15);
});


test("decisionSummary derives LIST blacklist decision with hit path", async () => {
  const deps = {
    machineReviewFindingRepo: {
      async findById() {
        return {
          id: 10,
          jobId: 20,
          taskId: 30,
          source: "METADATA",
          field: "isbn",
          dimension: "LIST",
          term: "9781000000000",
          context: "legacy",
          normalizationJson: {
            hit: {
              listEvidence: {
                authoritativeRule: true,
                listType: "BLACKLIST",
                effect: "DENY",
                matchKey: "9781000000000",
                source: "metadata",
              },
            },
          },
          ruleType: "LIST",
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          job: null,
        };
      },
      async findManyWithFeedbacks() {
        return [
          {
            ruleType: "LIST",
            term: "9781000000000",
            normalizationJson: { hit: { listEvidence: { listType: "BLACKLIST" } } },
          },
        ];
      },
    },
  };
  const result = await getMachineReviewFindingDetail({ deps, req: { params: { id: "10" } } });
  assert.equal(result.item.decisionSummary.decision, "PROHIBIT");
  assert.equal(result.item.decisionSummary.reason, "LIST_BLACKLIST");
});

test("decisionSummary derives LIST whitelist decision with fallback path", async () => {
  const deps = {
    machineReviewFindingRepo: {
      async findById() {
        return {
          id: 11,
          jobId: 21,
          taskId: 31,
          source: "METADATA",
          field: "isbn",
          dimension: "LIST",
          term: "9781000000001",
          context: "WHITELIST",
          normalizationJson: null,
          ruleType: "LIST",
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          job: null,
        };
      },
      async findManyWithFeedbacks() {
        return [{ ruleType: "LIST", term: "9781000000001", context: "WHITELIST", normalizationJson: null }];
      },
    },
  };
  const result = await getMachineReviewFindingDetail({ deps, req: { params: { id: "11" } } });
  assert.equal(result.item.decisionSummary.decision, "EXEMPT");
  assert.equal(result.item.decisionSummary.reason, "LIST_WHITELIST");
});

test("decisionSummary derives REVIEW for non-list hits", async () => {
  const deps = {
    machineReviewFindingRepo: {
      async findById() {
        return {
          id: 12,
          jobId: 22,
          taskId: 32,
          source: "TEXT",
          field: "summary_content",
          dimension: "SENSITIVE",
          term: "危险词",
          context: "legacy",
          normalizationJson: { hit: { locator: { snippet: "危险词" } } },
          ruleType: "TERM",
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          job: null,
        };
      },
      async findManyWithFeedbacks() {
        return [{ ruleType: "TERM", term: "危险词", normalizationJson: { hit: { locator: { snippet: "危险词" } } } }];
      },
    },
  };
  const result = await getMachineReviewFindingDetail({ deps, req: { params: { id: "12" } } });
  assert.equal(result.item.decisionSummary.decision, "REVIEW");
  assert.equal(result.item.decisionSummary.reason, "RULE_HITS");
});

test("decisionSummary derives NONE for explicit no-hit records and UNKNOWN when information is insufficient", async () => {
  const depsNone = {
    machineReviewFindingRepo: {
      async findById() {
        return {
          id: 13,
          jobId: 23,
          taskId: 33,
          source: "TEXT",
          field: null,
          dimension: "SENSITIVE",
          term: "",
          context: null,
          normalizationJson: null,
          ruleType: "",
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          job: null,
        };
      },
      async findManyWithFeedbacks() {
        return [{ ruleType: "", term: "", context: null, normalizationJson: null }];
      },
    },
  };
  const noneResult = await getMachineReviewFindingDetail({ deps: depsNone, req: { params: { id: "13" } } });
  assert.equal(noneResult.item.decisionSummary.decision, "NONE");
  assert.equal(noneResult.item.decisionSummary.reason, "NO_HITS");

  const depsUnknown = {
    machineReviewFindingRepo: {
      async findById() {
        return {
          id: 14,
          jobId: 24,
          taskId: 34,
          source: "METADATA",
          field: "isbn",
          dimension: "LIST",
          term: "9781000000004",
          context: "legacy-without-list-type",
          normalizationJson: null,
          ruleType: "LIST",
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          job: null,
        };
      },
      async findManyWithFeedbacks() {
        return [{ ruleType: "LIST", term: "9781000000004", context: "legacy-without-list-type", normalizationJson: null }];
      },
    },
  };
  const unknownResult = await getMachineReviewFindingDetail({ deps: depsUnknown, req: { params: { id: "14" } } });
  assert.equal(unknownResult.item.decisionSummary.decision, "REVIEW");
  assert.equal(unknownResult.item.decisionSummary.reason, "UNKNOWN");
});


test("idempotency key/hash keep stable for same raw input", () => {
  const rawSegments = [
    {
      field: "正文",
      source: "text",
      text: "  Foo\nBar  ",
      chapter: " 1 ",
      page: "  2",
      paragraph: " 3 ",
      segmentIndex: 99,
    },
  ];

  const beforeNormalized = normalizeSegmentsForIdempotency(rawSegments);
  const beforeHash = hashNormalizedSegments(beforeNormalized);
  const beforeKey = createIdempotencyKey({
    tenantId: 10,
    taskId: 20,
    provider: "LOCAL",
    configVersion: "v1",
    segmentsHash: beforeHash,
  });

  const standardized = standardizeSegments(rawSegments, { enableNFKC: true, enableHans: true });
  assert.equal(standardized[0].text, "Foo Bar");

  const afterNormalized = normalizeSegmentsForIdempotency(rawSegments);
  const afterHash = hashNormalizedSegments(afterNormalized);
  const afterKey = createIdempotencyKey({
    tenantId: 10,
    taskId: 20,
    provider: "LOCAL",
    configVersion: "v1",
    segmentsHash: afterHash,
  });

  assert.equal(beforeHash, afterHash);
  assert.equal(beforeKey, afterKey);
});


test("gapfold OFF keeps regex gap tolerance", () => {
  const regex = buildVariantRegex("炸药", { enableGapTolerance: true });
  assert.equal(regex.source.includes("[\\s\\W_]*"), true);
  assert.equal(regex.test("炸-药"), true);
});

test("gapfold ON removes regex gap tolerance while standardizeText handles gap", () => {
  const regex = buildVariantRegex("炸药", { enableGapTolerance: false });
  assert.equal(regex.source.includes("[\\s\\W_]*"), false);
  assert.equal(regex.test("炸-药"), false);
  assert.equal(standardizeText("炸-药", { enablePunctGapFold: true }), "炸药");
  assert.equal(standardizeText("炸_ 药", { enablePunctGapFold: true }), "炸药");
});

test("scan hit parity between OFF(regex-gap) and ON(gapfold)", () => {
  const base = {
    tenantId: 1,
    provider: "LOCAL",
    rulesSnapshot: { terms: [{ term: "炸药", dimension: "SENSITIVE", level: "HIGH" }], cooccurrences: [], matrixGroups: [], configVersion: "v1" },
  };
  const off = scanCore({
    ...base,
    segments: [{ source: "TEXT", text: "这里有炸-药" }],
    options: { mode: "terms", enablePunctGapFold: false },
  });
  const on = scanCore({
    ...base,
    segments: [{ source: "TEXT", text: standardizeText("这里有炸-藥與電腦", { enablePunctGapFold: true, enableHans: true }) }],
    options: { mode: "terms", enablePunctGapFold: true },
  });
  assert.equal(off.hits.length, 1);
  assert.equal(on.hits.length, 1);
});


test("hans conversion smoke on long text", () => {
  const text = "電腦軟體與網路檔案".repeat(1200);
  const start = Date.now();
  const out = standardizeText(text, { enableHans: true });
  const duration = Date.now() - start;
  assert.equal(typeof out, "string");
  assert.equal(out.includes("电脑软件与网络档案"), true);
  assert.equal(duration < 5000, true);
});


test("normalizationJson contains unified hit evidence structure", () => {
  const hit = {
    type: "COMPOSITE",
    termMain: "危险词",
    span: { start: 5, end: 11 },
    snippet: "示例危险词上下文",
    location: { source: "TEXT", field: "summary_content", segmentIndex: 0 },
    explain: {
      ruleId: "g-1",
      ruleType: "MATRIX",
      slop: 30,
      highlights: [{ term: "危险词" }, { term: "步骤" }],
      segmentIndex: 0,
    },
  };

  const normalization = buildNormalizationJsonFromHit(hit);
  assert.equal(normalization.hit.evidenceKind, "LEXICAL");
  assert.equal(normalization.hit.locator.span.start, 5);
  assert.equal(normalization.hit.matrixEvidence.relation, "CO_OCCURRENCE");
  assert.deepEqual(normalization.hit.matrixEvidence.elements, {
    anchors: [{ elementId: null, canonical: "危险词" }],
    contexts: [{ elementId: null, canonical: "步骤" }],
  });
  assert.equal(normalization.hit.ruleEvidence.ruleTrack, "ELEMENT_BASED");
  assert.equal(normalization.hit.ruleEvidence.relation, "CO_OCCURRENCE");
  assert.deepEqual(normalization.hit.ruleEvidence.elements, {
    anchors: [{ elementId: null, canonical: "危险词" }],
    contexts: [{ elementId: null, canonical: "步骤" }],
  });
  assert.equal(typeof normalization.hit.ruleEvidence.conditions, "object");
});

test("TERM hit ruleEvidence uses elementRef object shape", () => {
  const normalization = buildNormalizationJsonFromHit({
    type: "SINGLE",
    termId: 101,
    termMain: "炸药",
    language: "ZH",
    explain: {
      ruleType: "TERM",
      termId: 101,
      evidence: { language: "ZH" },
    },
  });
  assert.equal(Array.isArray(normalization.hit.ruleEvidence.elements), true);
  assert.deepEqual(normalization.hit.ruleEvidence.elements[0], {
    elementId: "TERM:101",
    canonical: "炸药",
    language: "ZH",
  });
});

test("list semantics stay authoritative while detector behavior remains unchanged", () => {
  const lists = {
    groups: [{ id: 1, groupName: "白名单", listType: "WHITE", enabled: true }],
    items: [{ id: 10, groupId: 1, matchType: "ISBN", matchValue: "9780000000001", enabled: true }],
  };
  const listHit = detectListByIsbn("9780000000001", lists);
  assert.equal(listHit.listType, "WHITE");

  const normalization = buildNormalizationJsonFromHit({
    type: "LIST_SIGNAL",
    termMain: "9780000000001",
    location: { source: "METADATA", field: "isbn" },
    explain: {
      ruleType: "LIST",
      listType: "WHITELIST",
      matchedGroups: [{ groupId: 1, itemId: 10 }],
    },
  });

  assert.equal(normalization.hit.listEvidence.authoritativeRule, true);
  assert.equal(normalization.hit.listEvidence.listType, "WHITELIST");
  assert.equal(normalization.hit.listEvidence.effect, "EXEMPT");
  assert.equal(normalization.hit.listEvidence.source, "metadata");
  assert.equal(normalization.hit.ruleEvidence.ruleTrack, "AUTHORITATIVE_METADATA");
  assert.equal(normalization.hit.ruleEvidence.listType, "WHITELIST");
  assert.equal(normalization.hit.ruleEvidence.decisionSemantic, "EXEMPT");
  assert.equal(normalization.hit.ruleEvidence.matchKey, "9780000000001");
});
