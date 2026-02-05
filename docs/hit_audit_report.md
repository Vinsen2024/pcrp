# 敏感元素命中（hit）链路巡检报告

> 目标：梳理“命中如何产生、如何计算风险、如何展示/编辑”，并标出图示方案需要新增/复用字段与接口。
> 本报告仅基于当前代码实现，不做推测。

## 0. 范围与定位方式

**服务/包范围**
- `services/audit-core`（核心审读服务：机审/人工审读/风险信号/风险事实）
- `services/extensions/ai`（AI 语义分析与 riskSignal 写入）
- `services/extensions/vector-filter`（向量语义命中与 riskSignal 写入）
- `services/audit-core/web`（审读前端）

**定位命令（示例）**
- `rg -n "machine-review" services/audit-core/src services/audit-core/web/src`
- `rg -n "riskSignal|RiskSignal" services/audit-core/src services/audit-core/web/src`
- `rg -n "RiskFact" services/audit-core/src services/audit-core/web/src`
- `rg -n "scanMachineReview" services/audit-core/src`
- `rg -n "sensitive" services/audit-core/src services/audit-core/web/src`

---

## 1. 命中生成入口（任务/接口/服务函数）

### 1.1 机审扫描（本地/租户规则）
**入口**
- API：`POST /api/machine-review/scan`（干跑/可选裁决）
- API：`POST /api/machine-review/run`（落库与写入 signals）
- 服务函数：`scanMachineReview`、`runMachineReview`

**输入（图书元数据字段 + 文本段）**
- 请求体：`taskId` + `segments[]`
  - `segments[]` 字段：`source`、`field`、`text`、`chapter`、`page`、`paragraph`
- 服务端会根据 `taskId` 拉取书籍并构造结构化元数据：
  - `title`、`author`、`publisher`（用于 metadata 命中，如敏感主体/主题）
  - `isbn`（用于清单命中）

**输出 hit 结构（scanResult.hits）**
- hit 通用结构（核心字段）：
  - `type`（SINGLE/COMPOSITE/ENTITY/THEME/LIST_SIGNAL/...）
  - `level`（HIGH/MEDIUM/LOW 或 null）
  - `termMain`、`termCompanions[]`
  - `field`、`location`（source/field/chapter/page/paragraph/segmentIndex）
  - `snippet`、`span{start,end}`、`explain`（规则与证据）
- 特殊类型：
  - 清单命中会注入 `LIST_SIGNAL`，并带 `explain.listType / matchedGroups` 等信息。

**风险等级与命中计算方式**
- 文本命中：从 **敏感库条目/共现规则** 的 `level` 读取（敏感库发布快照会归一化 level）。
- 清单命中：白名单 `LOW`、黑名单 `HIGH`（硬编码）。
- 敏感主体/主题：使用敏感库实体/主题条目的 `level`。
- 机审整体风险：`normalizeMachineResult(hitCount)`，仅按命中数量判断：`0 -> WHITE_0`，否则 `YELLOW_1`。
- “机审自动裁决”基于名单命中（白名单自动通过、黑名单自动拦截）。

**存储与关联**
- 命中明细：`MachineReviewFinding` 表（关联 `taskId`、`jobId`）。
- 风险信号：`RiskSignal` 表（`isbn` + `dimension` + `source` + `evidence`），不直接存 `bookId`。
- 任务：`ReviewTask.machineResult` 存机审结果（WHITE_0 / YELLOW_1 / GRAY_2）。

**人工增删改命中支持**
- 机审命中反馈：`POST /api/machine-review/findings/:id/feedback` 可标记 `CONFIRMED / FALSE_POSITIVE`。
- 机审命中本身不可在 UI 上直接编辑为新命中（仅反馈）。

---

### 1.2 平台机审（平台矩阵规则）
**入口**
- API：`POST /api/platform-machine-review/scan`
- API：`POST /api/platform-machine-review/run`

**输入**
- 与本地机审一致：`taskId` + `segments[]`
- 同样会基于 `taskId` 拉取书籍构建 metadata（作者/出版社等）用于敏感主体/主题命中。

**输出**
- 返回 hit 结构与本地机审一致（`SCAN_PROVIDER` 不同），证据 `context` 中附带 `origin: PLATFORM`。

**风险等级与命中计算**
- `SENSITIVE_MATRIX` 规则命中仍使用规则条目上的 level。
- 清单命中同样使用 `LOW/HIGH` 规则。

**存储与关联**
- findings 写入 `MachineReviewFinding`，signals 写入 `RiskSignal`（`dimension=SENSITIVE_MATRIX`）。

---

### 1.3 人工审读提交（人工命中）
**入口**
- API：`POST /api/tasks/:taskId/submit`

**输入**
- `sensitiveReason`、`sensitiveTerms[]`、`sensitiveEntities[]`、`sensitiveTopics[]` 等人工录入字段。

**输出**
- 生成 `ReviewRecord`（保存人工结果与敏感字段）。
- 同时写入 `RiskSignal`（维度：`SENSITIVE_REASON`、`SENSITIVE_TERM`、`SENSITIVE_ENTITY`、`SENSITIVE_TOPIC`）。

**风险等级**
- 人工风险等级使用 `humanResult` 字段（字典项），仅在提交时校验 BLACK/GRAY 需提供 sensitiveReason。

**人工增删改命中支持**
- UI 通过人工审读面板可增删改敏感词/主体/主题（在提交时固化）。
- `ReviewRecord` 保存敏感字段，无独立审计表，只有 `ReviewRecord` 与 `AuditLog`（任务提交）记录。

---

### 1.4 手工风险事实（RiskFact）
**入口**
- API：`GET/POST/PATCH/DELETE /api/books/:bookId/risk-facts`
- API：`POST /api/assets/:assetId/annotations/:annotationId/to-risk-fact`

**输入/输出**
- 人工创建/编辑时需要 `termMain`、`category`、`level`、`note`（`evidenceJson`/`locationJson` 会落库）。
- 资产标注转 RiskFact 会存 `locationJson`（含 bbox 等）、`evidenceJson`（图片 url、label）。

**存储与审计**
- `RiskFact` 表：`source` 为 `HUMAN`（更新时旧记录标记为 `HUMAN_UPDATED`，删除标记为 `HUMAN_DELETED`）。
- `createdBy` 字段存在，但无独立历史表。

---

### 1.5 扩展服务命中（AI / 向量过滤）
**AI 语义**
- API：`POST /api/ai/semantic`
- 基于 `RiskSignal` 生成 prompt，产出文本落库为 `RiskSignal`（dimension=`AI_SEMANTIC`）。

**向量过滤**
- API：`POST /extensions/vector-filter/evaluate`
- 返回 `risk_score` 与 `hit_topic`，并写入 `RiskSignal`（dimension=`SEMANTIC`，severity=medium/low）。

---

## 2. 相关 API 列表（method/path/request/response/关键字段）

> 仅列出与“命中/风险/裁决/证据”相关接口。

### 2.1 获取图书风险画像/命中列表
1) `GET /api/tasks/:taskId`
- **用途**：获取任务、图书元数据、机审结果（machineResult）。
- **响应关键字段**：`machineResult`、`book`（title/author/publisher/...）。

2) `GET /api/machine-review/findings?taskId=...`
- **用途**：机审命中列表。
- **响应关键字段**：`category/term/variant/context/offsetStart/offsetEnd`，`feedback`。

3) `GET /api/signals?isbn=...&dimension=...`
- **用途**：风险信号列表（机审/人工/AI/平台/向量）。
- **响应关键字段**：`dimension`、`evidence`、`source`、`severity`。

4) `GET /api/books/:bookId/risk-facts?taskId=...`
- **用途**：风险事实列表（人工/资产标注生成）。
- **响应关键字段**：`type`、`level`、`termMain`、`locationJson`、`evidenceJson`。

---

### 2.2 更新命中状态（确认/误报/调级）
1) `POST /api/machine-review/findings/:id/feedback`
- **用途**：确认或误报。
- **Request**：`{ status: "CONFIRMED" | "FALSE_POSITIVE", note?: string }`
- **Response**：`{ ok: true, feedback: ... }`

2) `PATCH /api/books/:bookId/risk-facts/:riskFactId`
- **用途**：人工风险事实调级/修改。
- **Request**：`{ termMain, category, level, note, taskId? }`
- **Response**：`{ ok: true, riskFact: ... }`（旧记录置为 `HUMAN_UPDATED`）

---

### 2.3 新增敏感元素/上传证据
1) `POST /api/books/:bookId/risk-facts`
- **用途**：新增人工风险事实。
- **关键字段**：`termMain` / `level` / `note`。

2) `POST /api/upload-sessions`
- **用途**：创建上传会话（图片证据）。
- **Request**：`{ taskId }`
- **Response**：`{ sessionId, mobileUrl, expireAt }`

3) `POST /api/upload-sessions/:sessionId/files`
- **用途**：上传图片（base64 或 multipart）。

4) `POST /api/assets/:assetId/annotations/:annotationId/to-risk-fact`
- **用途**：将标注转成 RiskFact（图片证据）。

---

### 2.4 裁决通过/驳回
1) `POST /api/tasks/:taskId/submit`
- **用途**：提交人工审读结果（通过/驳回）。
- **关键字段**：`decision`（PASS/PASS_AFTER_HANDLE/REJECT）、`passType`、`humanResult`、`sensitiveReason` 等。

2) 机审名单裁决（自动）
- `scan` 结果中包含 `decision`（AUTO_PASS/AUTO_BLOCK/NO_DECISION）。
- 与 `ReviewDecisionEvent` 记录联动（名单命中记录）。

---

## 3. 前端展示链路（React）

### 3.1 页面结构与展示位置
- 核心页面：`ReviewPage`（两栏结构：左栏=图书与机审信息/历史；右栏=人工审读操作）。
- 当前实现是**两栏布局**（非三栏），左栏包含：
  - `BookInfoCard`（图书信息）
  - `MachineReviewPanel` / `MachineReviewCard`（机审命中列表与摘要）
  - `PlatformMachineReviewPanel`（平台机审）
  - `ReviewHistoryPanel`（历史记录）
- 右栏是人工审读面板 `HumanReviewPanel`（录入敏感原因/等级/敏感词/主体/主题/上传证据）。

### 3.2 命中列表渲染方式
- 机审命中：`MachineReviewCard` 以卡片/列表展示（`category`、`term`、`context`）。
- 命中筛选：`MachineReviewCard` 提供 `category` 下拉筛选。
- 机审命中详情：`MachineReviewPanel` 支持选中命中并展示高亮详情（通过 `selectedFinding` 状态）。

### 3.3 点击命中后的展示
- `MachineReviewPanel` 在卡片内展示详细信息与高亮（非 Drawer/Modal）。
- 平台机审支持导出证据摘要 JSON 的 Modal。

### 3.4 UI 状态体现与修改
- 机审命中状态修改：`/api/machine-review/findings/:id/feedback`（确认/误报）
- 人工命中编辑：`HumanReviewPanel` 手动输入敏感词/主体/主题等，随提交落库。
- 风险等级展示：
  - 机审风险：`toRiskLevel(machineResult)`
  - 人工风险：`humanResult` 字典

### 3.5 数据获取与状态流转
- `useReviewPage` 负责拉取：任务、signals、findings、jobs、字典、上传会话。
- 前端状态流：React `useState` + `useEffect`，无 Redux / React Query。
- 机审刷新与人工提交由 `useReviewPage` 内部方法驱动。

---

## 4. 数据字典（命中对象统一结构）

> 当前命中对象存在多种形态：`MachineReviewScanHit`、`MachineReviewFinding`、`RiskSignal`、`RiskFact`。

### 4.1 命中类型 type
- `MachineReviewScanHit.type`：`SINGLE` / `COMPOSITE` / `ENTITY` / `THEME` / `LIST_SIGNAL` / `PATTERN` 等。
- `RiskSignal.dimension` 中的“命中维度”可视为另一种 type 体系。

### 4.2 风险维度 dimension（RiskSignal）
当前代码出现的枚举：
- `SENSITIVE_TERM`（机审/人工）
- `SENSITIVE_MATRIX`（平台机审）
- `TENANT_PATTERN`
- `SENSITIVE_REASON`
- `SENSITIVE_ENTITY`
- `SENSITIVE_TOPIC`
- `MACHINE_RESULT`
- `AI_SEMANTIC`
- `SEMANTIC`（向量过滤）

### 4.3 风险等级 level
- 命中 level：`HIGH` / `MEDIUM` / `LOW`（敏感库条目/名单命中）
- 机审整体风险：`WHITE_0` / `YELLOW_1` / `GRAY_2`（异常时）
- 人工风险等级：`human_result` 字典（字符串编码）

### 4.4 来源 source
- `MachineReviewScanHit.location.source`：`TEXT` / `METADATA` / `OCR` / `IMAGE` 等
- `RiskSignal.source`：`machine` / `human` / `ai` / `VECTOR_FILTER`

### 4.5 状态 status
- 机审命中反馈：`CONFIRMED` / `FALSE_POSITIVE`
- 风险事实没有显式 status，仅通过 `source=HUMAN_UPDATED/HUMAN_DELETED` 标识历史状态

### 4.6 证据 evidence
- MachineReviewScanHit：`explain` + `snippet` + `span`
- MachineReviewFinding：`context`（字符串/JSON） + `offsetStart/offsetEnd`
- RiskSignal：`evidence`（对象或 JSON 字符串）
- RiskFact：`evidenceJson` / `locationJson` / `explainJson`

> **建议统一形态**：优先聚合到 `RiskSignal` 作为统一的“命中证据”入口，配合 `dimension`/`source`/`severity` 统一展示；`MachineReviewFinding` 作为机审命中明细用于定位与反馈。

---

## 5. 为图示方案准备的最小变更清单

### 5.1 可直接复用字段
- 维度分布条：`RiskSignal.dimension` + 可从 `signals` 汇总 count。
- 风险等级：`MachineReviewScanHit.level` / `RiskFact.level` / `machineResult`（需归一化）

### 5.2 缺失字段（需新增）
- `unconfirmed_count`：当前无统一字段统计未确认命中，需要后端基于反馈/人工状态计算。
- `requires_human`：无字段标识需要人工复核（可新增到 `dimension` 或 `hit` 上）。
- `summary` 聚合口径：目前没有统一的 `/risk_profile/summary`，需要新增或在 `signals` 返回聚合。

### 5.3 需要新增/调整的 API
- 新增：`GET /api/risk-profile/summary?isbn=...`
  - 返回 `{ dimension, level, count, unconfirmed_count }`。
- 或扩展：`GET /api/signals` 增加 `summary` 输出（聚合维度/等级）。

### 5.4 前端新增组件与挂载点
- `DimensionDistributionBar`：挂载于 `ReviewPage` 左栏的机审摘要区或 `MachineReviewCard` 头部。
- `HitTableFilters`：在 `MachineReviewCard` 的筛选区扩展维度/等级筛选。
- `RadarSummary`（可选）：展示维度强度，用于风险画像面板。

### 5.5 估算修改涉及文件（分组）
**后端**
- `services/audit-core/src/application/use-cases/signals/listSignals.js`
- 新增 `services/audit-core/src/entrypoints/http/routes/riskProfile.js`
- Prisma / Repo 层扩展（如果需要聚合查询）

**前端**
- `services/audit-core/web/src/ui/pages/ReviewPage.tsx`
- `services/audit-core/web/src/ui/pages/review/MachineReviewCard.tsx`
- `services/audit-core/web/src/ui/pages/review/useReviewPage.ts`
- 新增组件目录：`services/audit-core/web/src/ui/components/DimensionDistributionBar.tsx`

---

## 附：关键路径速查
- 命中扫描核心：`services/audit-core/src/domain/machineReview/scanCore.js`
- 机审 scan/run 入口：`services/audit-core/src/entrypoints/http/routes/machineReview.js`
- 机审 scan 实现：`services/audit-core/src/application/use-cases/machineReview/scanMachineReview.js`
- 机审 run 实现：`services/audit-core/src/application/use-cases/machineReview/runMachineReview.js`
- 人工审读提交：`services/audit-core/src/application/use-cases/submitTaskReview.js`
- 风险信号查询：`services/audit-core/src/application/use-cases/signals/listSignals.js`
- 风险事实：`services/audit-core/src/application/use-cases/assets/*RiskFact*.js`
- 前端入口：`services/audit-core/web/src/ui/pages/ReviewPage.tsx`
- 前端数据流：`services/audit-core/web/src/ui/pages/review/useReviewPage.ts`
