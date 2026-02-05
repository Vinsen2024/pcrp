# MachineReviewFinding.context shape

## A) 写入 MachineReviewFinding 的位置（context 来源）

### 本地机审 / scan & run
```js
// services/audit-core/src/application/use-cases/machineReview/scanMachineReview.js:L97-L141
function toFindingFromHit({ hit, jobId, taskId, useMatrix }) {
  const spanStart = Number.isFinite(Number(hit?.span?.start)) ? Number(hit.span.start) : null;
  const spanEnd = Number.isFinite(Number(hit?.span?.end)) ? Number(hit.span.end) : null;
  const explain = hit?.explain;
  const snippet = typeof hit?.snippet === "string" ? hit.snippet : null;
  const source = String(hit?.location?.source || "TEXT").toUpperCase();
  const field = hit?.field == null || hit.field === "" ? null : String(hit.field);
  const chapter = hit?.location?.chapter != null ? String(hit.location.chapter) : null;
  const page = hit?.location?.page != null ? String(hit.location.page) : null;
  const paragraph = hit?.location?.paragraph != null ? String(hit.location.paragraph) : null;

  let context = snippet;
  if (useMatrix && explain) {
    const evidence = {
      ruleId: explain.ruleId ?? null,
      ruleName: explain.ruleName ?? null,
      slop: explain.slop ?? null,
      highlights: explain.highlights ?? null,
      segmentIndex: explain.segmentIndex ?? null,
      evidence: explain.evidence ?? null,
    };
    context = JSON.stringify(evidence);
  }

  const companions = Array.isArray(hit?.termCompanions) ? hit.termCompanions : [];
  const variant = companions.length > 0 ? String(companions[0]) : null;
  const categoryFromExplain = useMatrix
    ? hit?.explain?.ruleName
    : hit?.explain?.evidence?.category;

  return {
    jobId,
    taskId,
    source,
    field,
    category: String(categoryFromExplain || "SENSITIVE"),
    term: String(hit?.termMain || ""),
    variant,
    context,
    chapter,
    page,
    paragraph,
    offsetStart: spanStart,
    offsetEnd: spanEnd,
  };
}
```

同样逻辑也用于 `runMachineReview`：
```js
// services/audit-core/src/application/use-cases/machineReview/runMachineReview.js:L12-L56
function toFindingFromHit({ hit, jobId, taskId, useMatrix }) {
  const spanStart = Number.isFinite(Number(hit?.span?.start)) ? Number(hit.span.start) : null;
  const spanEnd = Number.isFinite(Number(hit?.span?.end)) ? Number(hit.span.end) : null;
  const explain = hit?.explain;
  const snippet = typeof hit?.snippet === "string" ? hit.snippet : null;
  const source = String(hit?.location?.source || "TEXT").toUpperCase();
  const field = hit?.field == null || hit.field === "" ? null : String(hit.field);
  const chapter = hit?.location?.chapter != null ? String(hit.location.chapter) : null;
  const page = hit?.location?.page != null ? String(hit.location.page) : null;
  const paragraph = hit?.location?.paragraph != null ? String(hit.location.paragraph) : null;

  let context = snippet;
  if (useMatrix && explain) {
    const evidence = {
      ruleId: explain.ruleId ?? null,
      ruleName: explain.ruleName ?? null,
      slop: explain.slop ?? null,
      highlights: explain.highlights ?? null,
      segmentIndex: explain.segmentIndex ?? null,
      evidence: explain.evidence ?? null,
    };
    context = JSON.stringify(evidence);
  }

  const companions = Array.isArray(hit?.termCompanions) ? hit.termCompanions : [];
  const variant = companions.length > 0 ? String(companions[0]) : null;
  const categoryFromExplain = useMatrix
    ? hit?.explain?.ruleName
    : hit?.explain?.evidence?.category;

  return {
    jobId,
    taskId,
    source,
    field,
    category: String(categoryFromExplain || "SENSITIVE"),
    term: String(hit?.termMain || ""),
    variant,
    context,
    chapter,
    page,
    paragraph,
    offsetStart: spanStart,
    offsetEnd: spanEnd,
  };
}
```

### 平台机审（platform machine review）
```js
// services/audit-core/src/application/use-cases/platformMachineReview/runPlatformMachineReview.js:L28-L63
function toFindingFromPlatformHit(hit) {
  const spanStart = Number.isFinite(Number(hit?.span?.start)) ? Number(hit.span.start) : null;
  const spanEnd = Number.isFinite(Number(hit?.span?.end)) ? Number(hit.span.end) : null;
  const companions = Array.isArray(hit?.termCompanions) ? hit.termCompanions : [];
  const variant = companions.length > 0 ? String(companions[0]) : null;
  const explain = hit?.explain || {};
  const source = String(hit?.location?.source || "TEXT").toUpperCase();
  const field = hit?.field == null || hit.field === "" ? null : String(hit.field);
  const chapter = hit?.location?.chapter != null ? String(hit.location.chapter) : null;
  const page = hit?.location?.page != null ? String(hit.location.page) : null;
  const paragraph = hit?.location?.paragraph != null ? String(hit.location.paragraph) : null;

  const evidence = {
    origin: "PLATFORM",
    ruleId: explain.ruleId ?? null,
    ruleName: explain.ruleName ?? null,
    score: null,
    slop: explain.slop ?? null,
    segmentIndex: explain.segmentIndex ?? null,
    segmentSource: source,
    highlights: explain.highlights ?? null,
  };

  return {
    source,
    field,
    category: String(explain.ruleName || "SENSITIVE_MATRIX"),
    term: String(hit?.termMain || ""),
    variant,
    context: JSON.stringify(evidence),
    chapter,
    page,
    paragraph,
    offsetStart: spanStart,
    offsetEnd: spanEnd,
  };
}
```

### context 里包含字段（写入时）
- 本地机审：
  - **非 matrix 模式**：`context = snippet`（纯文本，非 JSON）。
  - **matrix 模式**：`{ ruleId, ruleName, slop, highlights, segmentIndex, evidence }`。
- 平台机审：`{ origin, ruleId, ruleName, score, slop, segmentIndex, segmentSource, highlights }`。

**是否包含 level / severity / listType / decision？**
- 写入时未包含这些字段。
- `listType` / `decision` 存在于 `scanResult` 的 listHit / decision 结构，但不会写入 MachineReviewFinding.context。

---

## B) parseMachineContext 解析逻辑

```ts
// services/audit-core/web/src/ui/pages/review/utils.ts:L21-L59
export type MachineReviewContext = {
  origin?: string
  ruleId?: number
  ruleName?: string
  score?: number | null
  patternId?: number
  patternName?: string
  tag?: string
  segmentIndex?: number
  segmentSource?: string
  highlights?: Array<{ term: string; start: number; end: number }>
  suppressed?: boolean
  suppressedReason?: string | null
  patternType?: string
  termGroupId?: number | null
  anchorGroupId?: number | null
  contextGroupId?: number | null
  distance?: number | null
  scope?: string | null
  excludeGroupId?: number | null
  excludeDistance?: number | null
}

export function parseMachineContext(raw?: string | null): MachineReviewContext {
  if (!raw) return { highlights: [] }
  try {
    const parsed = JSON.parse(raw) as MachineReviewContext
    const highlights = Array.isArray(parsed.highlights) ? parsed.highlights.filter(Boolean) : []
    return { ...parsed, highlights }
  } catch {
    return { highlights: [] }
  }
}
```

### parseMachineContext 可解析字段清单
`origin`, `ruleId`, `ruleName`, `score`, `patternId`, `patternName`, `tag`, `segmentIndex`, `segmentSource`, `highlights`, `suppressed`, `suppressedReason`, `patternType`, `termGroupId`, `anchorGroupId`, `contextGroupId`, `distance`, `scope`, `excludeGroupId`, `excludeDistance`。

---

## 结论（稳定性）
- **level / severity / listType / decision**：`context` 不包含这些字段，无法稳定解析。
- **最接近字段**：
  - 本地机审（matrix）：`ruleName`, `ruleId`, `highlights`, `evidence`。
  - 平台机审：`origin=PLATFORM`, `ruleName`, `ruleId`, `segmentSource`, `highlights`。
  - 非 matrix：`context` 可能是纯文本 snippet（无法 JSON 解析，只能用于展示）。
