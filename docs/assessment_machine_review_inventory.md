# NewReviewPage 机审信息盘点报告

## 0. 结论：旧模块是否还在、为什么你现在看不到
- **旧模块仍在**：`/api/machine-review/scan` 主链路、`ScanResult.hits` 列表、规则元信息展示、平台机审 tab（`/api/platform-machine-review/scan`）都还在 NewReviewPage 内，且代码提交时间较早（2026-01-24 ~ 2026-01-29）。
- **你“看不到旧模块”的主要原因不是被删，而是被新交互层“包裹/筛选”**：
  1) 新增了“非 Matrix 过滤”(`isMatrixLikeHit`) 后，`textHitsWithMeta` 会被再次收窄到 `nonMatrixTextHits`；
  2) 又叠加了“维度 + 解释码 + 状态”二次筛选，最终展示的是 `filteredNonMatrixTextHits` 而非原始 `scanHits`；
  3) 当命中名单自动裁决 + 其它风险点时，风险区块会默认折叠进 `<details>`，视觉上像“没了”。
- **新模块明显存在且是最近新增**：风险画像模块、解释码筛选、三态回写（含 findingId 映射）、命中详情面板、稳定 identity key 等，blame 集中在 2026-02-05/02-06。

---

## 1. 数据源清单（API/State/触发点）

### 1.1 路由入口确认（步骤1）
- 路由：`/app/review/tasks/:taskId/assessment`
- 指向组件：`<AssessmentRouteGuard><NewReviewPage /></AssessmentRouteGuard>`
- 文件：`services/audit-core/web/src/router.tsx` (行 78-83)

```tsx
<Route
  path="review/tasks/:taskId/assessment"
  element={
    <AssessmentRouteGuard>
      <NewReviewPage />
    </AssessmentRouteGuard>
  }
/>
```

> 旁证：`/review/tasks/:taskId/new`、`/v2` 也都重定向到 `../assessment`。

### 1.2 NewReviewPage 直接 import 的本地机审相关模块
- `./modules/RiskProfileModule`
- `./modules/riskProfile`
- `./modules/assessmentScanFields`（为 scan 构造 metadata segments）

### 1.3 机审 API 全量枚举（仅 NewReviewPage 及其直引模块）

1) **自主机审扫描**
- URL: `POST /api/machine-review/scan?dryRun=true&includeDecision=1`
- 触发：`useEffect([task])`，任务加载完成后自动触发
- 请求体：`{ taskId, segments }`，`segments` 由 `buildMetadataSegments(task)` 从 `ASSESSMENT_SCAN_FIELDS` 抽取书籍元数据文本构建
- 入站 state：
  - `setScanHits(resp.scanResult.hits)`
  - `setScanConfigVersion(...)`
  - `setDecision(resp.decision ?? null)`
  - 错误走 `setScanErr(...)`

2) **机审 findings 回填（持久化记录）**
- URL: `GET /api/machine-review/findings?taskId=${task.id}`
- 触发：`useEffect([task])`
- 处理：把 finding 归一化成
  - `assessmentHitFindingIdMap[key] = finding.id`
  - `assessmentHitStatusMap[key] = CONFIRMED/FALSE_POSITIVE`
  - key 由 `toPersistedFindingIdentityKey(finding)` 生成

3) **机审反馈提交（三态中的两种落库）**
- URL: `POST /api/machine-review/findings/${findingId}/feedback`
- 触发：点击“确认/误报”按钮（列表项和详情面板都可触发）
- 请求体：`{ status: 'CONFIRMED' | 'FALSE_POSITIVE' }`
- 入站 state：
  - optimistic 更新 `assessmentHitStatusMap`
  - `assessmentHitPendingMap[key]` 控制按钮 pending
  - 失败时回滚 `assessmentHitStatusMap`，并设置 `assessmentFeedbackErr`

4) **平台机审扫描**
- URL: `POST /api/platform-machine-review/scan?dryRun=true`
- 触发：`useEffect([machineReviewTab, platformEnabled, task])` 且条件满足“启用平台能力 + 当前 tab=PLATFORM + task 存在”
- 请求体：`{ taskId, segments }`
- 入站 state：
  - `setPlatformScanHits(resp.scanResult.hits)`
  - `setPlatformScanConfigVersion(...)`
  - `setPlatformScanErr(...)`

5) **非机审主接口但影响机审解释展示**
- URL: `GET /api/sensitive/rules/meta?...`
- 触发：命中 ruleId/version 变化后（对应 useEffect 的 ruleIds + configVersions 依赖）
- 作用：补齐 rule 状态（生效/停用）与发布时间，渲染在机审命中列表中
- 入站 state：`ruleMetaMap`、`ruleMetaErr`、`loadingRuleMeta`

### 1.4 明确“未出现”的候选接口
- **未发现** `/api/machine-review/run`
- **未发现** `/api/signals?...`
- **未发现** `/api/platform-machine-review/*` 的其他接口（仅 scan）
- **未发现** `machineResult` 字段链路（主要使用 `scanResult.hits`）

---

## 2. 展示模块清单（UI区块/数据/交互）

### 2.1 风险画像分布（非 Matrix）
- 标题：`风险画像分布（非 Matrix）`
- 渲染数据：`nonMatrixProfileHits + assessmentHitStatusMap`
- 交互：
  - 状态筛选（UNHANDLED/ALL/CONFIRMED/FALSE_POSITIVE）
  - 维度筛选（点击维度卡）
  - 解释码筛选（仅在选定维度时出现）
  - 清除维度筛选
- 后端接口：无直接请求；消费上游 scan + findings 数据

### 2.2 敏感词命中列表（ScanResult.hits 的非 Matrix 子集）
- 标题：`敏感词命中（ScanResult.hits）`
- 渲染数据：`filteredNonMatrixTextHits`
- 展示内容：命中项、等级、字段、snippet、解释码、规则状态（停用提示）、规则版本/发布时间
- 交互：
  - 点击列表项切换“命中详情”
  - 每项“确认/误报”按钮提交反馈
  - 展开 `查看结构化解释`
- 后端接口：
  - 数据源来自 `/api/machine-review/scan`
  - 反馈走 `/api/machine-review/findings/:id/feedback`
  - 规则补充信息来自 `/api/sensitive/rules/meta`

### 2.3 命中详情面板
- 标题：`命中详情`
- 渲染数据：`selectedHit` + 派生字段（reasonCode、dimension、位置、snippet）
- 交互：详情面板内同样可执行“确认/误报”反馈
- 后端接口：同 2.2（提交 feedback）

### 2.4 平台机审命中
- 标题：`平台机审命中`
- 渲染数据：`platformScanHits`
- 交互：tab 切换到“平台机审”触发加载；支持展开“查看结构化解释”
- 后端接口：`/api/platform-machine-review/scan?dryRun=true`

### 2.5 机审 tab 容器 + 名单裁决提示层
- 文案：`自主机审 / 平台机审` tab；`名单自动裁决 · 自动通过/自动拦截`
- 作用：控制显示“自主机审风险区块”或“平台机审区块”；名单自动裁决 + 其它风险点时默认折叠机审区块
- 后端接口：不直接请求（但依赖 `/api/machine-review/scan` 返回 decision）

### 2.6 旧式摘要预览（Profile Preview）
- 标题：`已确认风险点（Profile Preview）`
- 渲染数据：`imageFacts + textHits.slice(0,5)`，文本命中直接标注“来源：machine-review/scan”
- 交互：展示为主（无反馈动作）
- 后端接口：文本来自 `/api/machine-review/scan`

---

## 3. 处理机制清单（三态/非matrix/key映射/聚合）

### 3.1 三态机制（UNHANDLED / CONFIRMED / FALSE_POSITIVE）
- 计算：`getAssessmentHitStatus(key, statusMap)`，若无记录默认 `UNHANDLED`
- 回填：
  - 页面初始化从 `/api/machine-review/findings?taskId` 读 persisted findings
  - 将 `feedback.status` 归一到 `assessmentHitStatusMap`
- 提交：
  - 点击按钮调用 `submitFindingFeedback(hit, status)`
  - 先以 `toAssessmentHitIdentityKey(hit)` 找 `assessmentHitFindingIdMap[key]`
  - 无 findingId 则提示“暂无可回写落库记录”
  - 有 findingId 则 optimistic 更新 -> 调 feedback API -> 成功确认状态/失败回滚

### 3.2 非 Matrix 命中判定（isMatrixLikeHit）
规则：满足任一即认为“Matrix-like”，会从风险画像及主命中筛选中排除：
- `Boolean(hit.explain?.ruleName || hit.explain?.ruleId)`
- `hit.explain?.evidence?.origin` 归一为大写后等于 `PLATFORM`

### 3.3 identityKey 映射（hit -> persisted findingId）
- `toAssessmentHitIdentityKey(hit)` 与 `toPersistedFindingIdentityKey(finding)` 采用同构拼接：
  `category + term + field + offsetStart + offsetEnd + chapter + page + paragraph`
- 通过相同 key 关联：
  - `assessmentHitFindingIdMap[key] => findingId`
  - `assessmentHitStatusMap[key] => 当前反馈状态`

### 3.4 聚合统计口径
- 维度聚合：`computeRiskProfileRows` 按 `explain.evidence.dimension` 聚合 total/unhandled/confirmed/falsePositive
- 状态聚合：由 `statusMap` 决定，缺失即 UNHANDLED
- 解释码聚合：`computeReasonCodeOptions` 在当前筛选基集上按 `reasonCode` 计数排序
- 列表过滤：`filterHitsByDimensionReasonStatus` 同时套用维度 + 解释码 + 状态三层过滤

---

## 4. 新旧划分清单（每项标 NEW/OLD + 证据）

> 判定基准：优先 `git blame` 最近提交时间；补充以变量/函数结构特征。

### A) OLD（原有/较早存在）
1. **自主机审 scan 主链路（scan + decision）** — OLD  
   证据：`/api/machine-review/scan` 相关逻辑主要来自 `6701a1c6`（2026-01-24）及 `5e647371`（2026-01-25）。
2. **敏感词命中列表基础渲染（标题、snippet、结构化解释）** — OLD  
   证据：多数基础行由 `5e647371`（2026-01-25）提交。
3. **规则元信息提示（停用规则提示、发布时间）** — OLD  
   证据：相关渲染区块主要为 `5e647371` / `edf34ec4`（2026-01-25）。
4. **平台机审 tab 与平台 scan 列表** — OLD  
   证据：`abdaca1a`（2026-01-29）引入平台 tab 与 `/api/platform-machine-review/scan`。
5. **Profile Preview 里 machine-review/scan 来源摘要** — OLD  
   证据：对应区段来源于 2026-01-25 的早期提交。

### B) NEW（最近新增/替换）
1. **风险画像模块（RiskProfileModule）整体** — NEW  
   证据：`RiskProfileModule.tsx` 与 `riskProfile.ts` 全文件 `d06b8a7a`（2026-02-06）。
2. **三态状态筛选 + 解释码二次筛选** — NEW  
   证据：`selectedReasonCode`, `assessmentStatusFilter` 及筛选链路 blame 在 `3de9aaef`/`f559ee1b`（2026-02-05）与 `d06b8a7a`（2026-02-06）。
3. **findings 持久化回填 + feedback 落库机制** — NEW  
   证据：`assessmentHitFindingIdMap/assessmentHitPendingMap/submitFindingFeedback` 为 `706a19b6`（2026-02-05）。
4. **命中详情面板（selectedHit）** — NEW  
   证据：`selectedHitKey/命中详情` 区块主要由 `9e85c118`、`1e8b3424`、`6f9dfea7`（2026-02-05）贡献。
5. **稳定 identity key 规则（含 chapter/page/paragraph）** — NEW  
   证据：`toAssessmentHitIdentityKey` / `toPersistedFindingIdentityKey` 在 `706a19b6` + `d4398505`（2026-02-05）完善。
6. **非 matrix 判定 isMatrixLikeHit** — NEW  
   证据：函数由 `3de9aaef`（2026-02-05）引入。

---

## 5. 建议：若要“恢复旧模块信息”，应在哪个位置/条件下重新挂载（3条）
1. 在“敏感词命中（ScanResult.hits）”区块增加一个**“显示全部（含 Matrix-like）”开关**，切换 `filteredNonMatrixTextHits` 与 `textHitsWithMeta`。
2. 在风险画像区块旁增加**“当前过滤器命中数/原始命中数”**提示，避免误判“旧模块消失”。
3. 在 `listDecisionWithOther` 折叠态下增加**默认展开策略或显式 CTA**（例如“点击查看机审命中详情”），减少被折叠造成的“看不到”。
