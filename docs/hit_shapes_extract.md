# Hit shapes extract

## A. MachineReviewFinding shape

### 关键代码片段

**请求触发（taskId query 参数）**
```ts
// services/audit-core/web/src/ui/pages/review/useReviewPage.ts:L449-L454
setMachineFindingsLoading(true)
const findingsResp = await apiGet<{ items: MachineReviewFinding[] }>(
  `/api/machine-review/findings?taskId=${t.id}`
)
if (!cancelled) setMachineFindings(findingsResp.items || [])
```

**类型定义（前端）**
```ts
// services/audit-core/web/src/types/dto.ts:L153-L170
export type MachineReviewFinding = {
  id: number
  jobId: number
  taskId: number
  source: string
  field?: string | null
  category: string
  term: string
  variant?: string | null
  context?: string | null
  chapter?: string | null
  page?: string | null
  paragraph?: string | null
  offsetStart?: number | null
  offsetEnd?: number | null
  createdAt: string
  feedback?: MachineReviewFeedback | null
}
```

**UI 渲染使用字段（本地机审）**
```tsx
// services/audit-core/web/src/ui/pages/review/MachineReviewCard.tsx:L118-L135
{visibleFindings.map((finding) => (
  <div key={finding.id} className="softPanel" style={{ marginTop: 8 }}>
    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
      <span className="badge">{finding.category}</span>
      <span className="pill">{finding?.term ?? '-'}</span>
      {finding.variant && <span className="small">变体：{finding.variant}</span>}
      <span className="small">来源：{finding.source}</span>
    </div>
    <div className="small" style={{ marginTop: 4 }}>
      位置：{[
        finding.chapter && `章节 ${finding.chapter}`,
        finding.page && `页码 ${finding.page}`,
        finding.paragraph && `段落 ${finding.paragraph}`,
      ]
        .filter(Boolean)
        .join(' / ') || '未知'}
    </div>
    <div className="small" style={{ marginTop: 4 }}>上下文：{finding.context || '暂无上下文'}</div>
  </div>
))}
```

**UI 渲染使用字段（平台机审差异）**
```tsx
// services/audit-core/web/src/ui/pages/review/PlatformMachineReviewPanel.tsx:L64-L74
const findingRows = useMemo(() => (
  findings.map((finding) => {
    const context = parseMachineContext(finding.context)
    const ruleName = context?.ruleName || finding.category
    return {
      id: finding.id,
      ruleName,
      term: finding.term,
      variant: finding.variant,
      source: finding.source,
    }
  })
), [findings])
```

### 字段清单（UI 实际读取）
- 通用：`id`, `category`, `term`, `variant`, `source`, `context`, `chapter`, `page`, `paragraph`
- 平台机审差异：通过 `context` 中的 `origin` 过滤，仅展示 `origin=PLATFORM` 的 findings（逻辑在平台面板中）。

### 结论
- **维度聚合**：可稳定使用 `category` 做聚合；`source` 可用于来源分组。
- **未确认统计**：前端拿到的 finding 本体不含状态，仅 `feedback` 存在于类型定义中但当前渲染未消费，需要额外拉取/渲染 `feedback.status` 才能做“未确认”统计。

---

## B. RiskFact.category options

### 关键代码片段

**后端 RiskFact schema（无 category 字段，仅 JSON）**
```prisma
// services/audit-core/server/prisma/schema.prisma:L754-L766
model RiskFact {
  id             String          @id @default(uuid())
  tenantId       Int
  bookId         String
  bookVersion    String?
  taskId         Int?
  source         String
  type           String
  level          String?
  termMain       String?
  termCompanions String?
  locationJson   String
  evidenceJson   String?
  explainJson    String?
  createdBy      Int?
  createdAt      DateTime         @default(now())
}
```

**后端创建时 category 的使用位置（落到 evidenceJson / locationJson）**
```js
// services/audit-core/src/application/use-cases/assets/createManualRiskFact.js:L31-L44
const category = normalizeText(req.body?.category) || "TERM";
const level = normalizeText(req.body?.level) || null;
const note = normalizeText(req.body?.note) || null;

const evidenceJson = parseJsonField(
  JSON.stringify({ category, note }),
  { field: "evidenceJson", required: true }
);

const locationJson = parseJsonField(
  JSON.stringify({ source: "HUMAN", field: category }),
  { field: "locationJson", required: true }
);
```

**前端表单 category 选项（硬编码）**
```tsx
// services/audit-core/web/src/ui/pages/review-new/NewReviewPage.tsx:L2537-L2553
<select
  className="select"
  value={manualRiskCategory}
  onChange={(e) => setManualRiskCategory(e.target.value as 'TERM' | 'ENTITY' | 'THEME')}
>
  <option value="TERM">敏感词</option>
  <option value="ENTITY">敏感主体</option>
  <option value="THEME">敏感主题</option>
</select>
```

**前端提交 category（传给后端）**
```ts
// services/audit-core/web/src/ui/pages/review-new/NewReviewPage.tsx:L2242-L2256
await apiPost(`/api/books/${bookId}/risk-facts`, {
  taskId,
  category: manualRiskCategory,
  termMain: term,
  level: manualRiskLevel,
  note: manualRiskNote.trim(),
})
```

### 字段清单（category 相关）
- 后端持久化：无独立 `category` 列；category 仅存在于 `evidenceJson.category` 与 `locationJson.field`。
- 前端表单：`TERM` / `ENTITY` / `THEME`（硬编码选项）。

### 结论
- **category 枚举**：后端没有 enum/约束，属于自由字符串；前端表单通过 `<select>` 限制为 `TERM/ENTITY/THEME`。
- **维度聚合**：如果从 RiskFact 聚合维度，需要解析 `evidenceJson.category`；且由于后端未约束，依赖前端选项（当前为三类）。
- **未确认统计**：RiskFact 没有确认状态字段，无法直接做“未确认”统计。

