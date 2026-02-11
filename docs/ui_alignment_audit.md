# UI 对齐审计报告：敏感元素库 / 过滤规则库 / 清单管理 / 审读结果 / 审计

> 本报告仅做现状盘点与建议，不涉及代码改动。扫描基于当前主分支最新实现（含 Rule Library 与 LIST 黑白名单互斥能力）。

## 1. 扫描范围与方法

- 前端范围：`services/audit-core/web/src/router.tsx`、`services/audit-core/web/src/ui/layouts/TenantLayout.tsx` 及 admin-sensitive / review 页面。
- 后端范围：`services/audit-core/src/entrypoints/http/routes/*.js`、`services/audit-core/src/application/use-cases/machineReview/*.js`。
- 关注点：
  - 模块入口与路径
  - 页面组件与 API client 对应关系
  - 关键解释字段（`decisionSummary`、`normalizationJson.hit.*`、`ruleEvidence`、`rulesetHash/effectiveAt`）的“后端提供 vs UI 展示”对齐情况

---

## 2. 前端（React）覆盖盘点

## 2.1 路由与导航入口

### 已有入口

- 敏感元素库主导航分组存在，含：敏感词、待处理、主体、主题、清单、版本发布、过滤规则库、机审测试器。
  - 导航定义：`TenantLayout.tsx` -> `NavLink`。
- 路由存在：
  - 元素与清单：
    - `/app/admin/sensitive/terms`
    - `/app/admin/sensitive/entities`
    - `/app/admin/sensitive/themes`
    - `/app/admin/sensitive/cooccurrence`
    - `/app/admin/sensitive/lists/groups`
    - `/app/admin/sensitive/releases`
  - 规则库：
    - `/app/admin/sensitive/rules`
    - `/app/admin/sensitive/rules/:ruleId`
  - 审读：
    - `/app/review/:taskId`
    - `/app/review/tasks/:taskId/assessment`

### 缺口

- 无“审计查询（audit query）”前端入口/路由（未发现对应页面）。
- 规则库与清单/元素之间暂无显式双向跳转（规则详情页只展示 JSON）。

## 2.2 模块逐项盘点

## A) 敏感元素库（existing）

### 页面与组件

- `SensitiveTermsLibraryPage`、`SensitiveEntitiesPage`、`SensitiveThemesPage`、`SensitiveCooccurrencePage`、`SensitivePendingPage`。
- 清单相关页面：`SensitiveListGroupsPage`、`SensitiveListItemsPage`（路由已保留）、发布页 `SensitiveReleasesPage`。

### API 使用

- 主要通过 `apiGet/apiPost/apiPut/apiPatch` 调用 `/api/admin/sensitive/*`。
- 清单导入新增走 `POST /api/machine-review/lists/:id/items/import`（在 `SensitiveListGroupsPage.tsx` 中）。

### 字段展示重点

- 当前生效版本（`configVersion`）在清单管理页展示。
- 发布预览、历史版本、Active 切换、撤回生效在 `SensitiveReleasesPage` 已覆盖。

## B) 过滤规则库（rules list/detail）

### 页面与组件

- 列表页：`RuleListPage.tsx`
- 详情页：`RuleDetailPage.tsx`
- API client：`web/src/api/machineReviewRules.ts`

### API 使用

- `getRules(params)` -> `GET /api/machine-review/rules`
- `getRuleDetail(ruleId)` -> `GET /api/machine-review/rules/:ruleId`

### 列表/详情字段

- 列表：`ruleType`、`ruleTrack`、`ruleId`、`summary`
- 详情：`ruleId`、`ruleType`、`ruleTrack`、`effectiveAt`、`rulesetHash`、`ruleEvidence(JSON)`

### 重点检查结果

- LIST 展示已可见 `ruleEvidence` 原始 JSON，理论包含 `listType/decisionSemantic/matchKey/source`；但未结构化成专门字段区域（可读性一般）。
- 规则页暂无跳转到“对应清单分组/元素详情”的链接。

## C) 清单管理（lists/import/publish/release history）

### 页面与组件

- 清单分组与条目：`SensitiveListGroupsPage.tsx`
- 发布与历史：`SensitiveReleasesPage.tsx`

### API 使用

- 分组/条目 CRUD：`/api/admin/sensitive/lists/groups|items...`
- 导入：`POST /api/machine-review/lists/:id/items/import`
- 发布：`POST /api/admin/sensitive/releases/:id/publish`
- Active/draft/preview：`/api/admin/sensitive/releases/*`

### 关键覆盖

- 导入结果面板已展示：`importedCount / skippedDuplicatesCount / invalidCount / conflictCount` + `conflictSamples` 表。
- 发布冲突明细已展示：`conflictSamples` 表，发布失败时阻断。
- 具备发布历史列表、激活、撤回、删除草稿。

## D) 审读结果（job/finding/decision）

### 页面与组件

- 新审读主页面：`review-new/NewReviewPage.tsx`
- 旧审读数据流：`review/useReviewPage.ts`
- finding 详情请求：`review-new/services/findingDetail.ts`

### API 使用

- findings 列表：`GET /api/machine-review/findings?taskId=...`
- finding 详情：`GET /api/machine-review/findings/:id`
- 反馈：`POST /api/machine-review/findings/:id/feedback`
- run/scan：`POST /api/machine-review/run`、`POST /api/machine-review/scan`

### 字段消费现状

- Explain 弹窗当前主要读取 `normalizationJson` 顶层字段（如 `matchSource/matchedText/canonical/matchedBy/rule.ruleName`）。
- `decisionSummary`、`normalizationJson.hit.ruleEvidence/listEvidence/matrixEvidence/locator` 尚未成为审读详情主展示字段。
- 当前无“从 finding 跳转到 Rule 详情 / List 详情”的显式链路。

## E) 审计（audit query UI）

- 前端未发现审计查询页面或路由。
- `NewReviewPage.tsx` 有 audit 相关 TODO/会话内临时记录，但未接后端持久化审计接口。

---

## 3. 后端接口 / Use-case 对齐盘点

## 3.1 已实现接口（与本次主题相关）

### 规则库

- `GET /api/machine-review/rules` -> `listMachineReviewRules`
- `GET /api/machine-review/rules/:ruleId` -> `getMachineReviewRuleDetail`
- 路由文件：`src/entrypoints/http/routes/machineReview.js`

### 清单管理与发布

- `POST /api/machine-review/lists/:id/items/import` -> `importMachineReviewListItems`
- `POST /api/machine-review/lists/:id/publish` -> `validateMachineReviewListPublish`
- `POST /api/admin/sensitive/releases/:id/publish`（发布前全局冲突防线）
- 路由文件：`machineReview.js`、`adminSensitiveLibrary.js`、`adminSensitiveLists.js`

### 审读结果

- `GET /api/machine-review/findings/:id` -> `getMachineReviewFindingDetail`
- `GET /api/machine-review/findings` -> `listMachineReviewFindings`

### 审计（内部）

- `queryMachineReviewFindingsAudit` use-case 已实现（支持按 `rulesetHash/effectiveAt/ruleTrack/ruleType/listType/decision` 过滤）
- 但当前未挂路由（未发现对应 HTTP endpoint）。

## 3.2 “后端返回字段 vs UI展示”观察

- finding 详情已返回：`decisionSummary`、`ruleId/ruleType/rulesetHash`、`job.effectiveAt/job.rulesetHash`、`normalizationJson`。
- `normalizationJson.hit` 已可承载 `locator/match/listEvidence/matrixEvidence/ruleEvidence`，但 UI 仅部分消费。
- 规则库接口已返回 `ruleEvidence/effectiveAt/rulesetHash`，UI 有基础展示，但缺结构化呈现与跨模块跳转。

---

## 4. 对齐差异表

## A) UI 覆盖矩阵（模块 x 能力）

| 模块 | 查看 | 编辑 | 发布 | 生效/激活 | 回滚/撤回 | 关联跳转 | 解释一致性（hit优先） | 备注 |
|---|---|---|---|---|---|---|---|---|
| 敏感元素（terms/entities/themes/cooccurrence） | ✅ | ✅ | 通过 release 统一发布 ✅ | ✅ | ✅ | ⚠️ 与规则库弱关联 | ⚠️ 审读侧未充分消费 hit 字段 | 元素 CRUD 完整 |
| 过滤规则库（TERM/ENTITY/THEME/MATRIX/LIST） | ✅（list/detail） | ❌ | ❌ | N/A | N/A | ⚠️ 缺少跳转至元素/清单详情 | N/A | MVP 只读达成 |
| 清单管理（groups/items/import/publish/history） | ✅ | ✅ | ✅ | ✅ | ✅（deactivate/activate） | ⚠️ 与规则详情未互链 | N/A | 冲突拒绝与明细展示已覆盖 |
| 审读结果（job/finding/decision） | ✅（列表+详情） | 反馈状态可改 ✅ | N/A | N/A | N/A | ⚠️ 缺 finding→rule/list 跳转 | ⚠️ 目前非 hit-first 完整展示 | decisionSummary 未充分可视化 |
| 审计（audit query） | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | 后端 use-case 有，UI 无 |

## B) 字段对齐表（后端字段 vs UI）

| 后端字段 | 当前 UI 展示 | 建议展示位置 | 优先级 |
|---|---|---|---|
| `decisionSummary.decision/reason/evidence` | N（审读详情未显式展示） | 审读详情侧栏“机审裁决摘要” | P0 |
| `normalizationJson.hit.match`（`matchKind/canonical/language`） | N | 审读 Explain 弹窗“命中归因”分组 | P0 |
| `normalizationJson.hit.ruleEvidence` | 规则详情 Y（raw JSON），审读 N | 规则详情结构化区 + 审读详情“规则证据” | P0 |
| `normalizationJson.hit.listEvidence` | N | 审读详情中 LIST 命中卡片 | P0 |
| `normalizationJson.hit.matrixEvidence` | N | 审读详情中 MATRIX 命中卡片 | P1 |
| `normalizationJson.hit.locator`（`span/sourceScope/locatorLevel/snippet`） | N | 审读详情“定位信息”区块 | P1 |
| `finding.ruleId/ruleType` | 局部（部分页面有 ruleId 文本） | finding 行 + 详情，并可点击跳转规则详情 | P0 |
| `finding.rulesetHash` + `job.effectiveAt` | 规则详情部分有，审读基本 N | 审读详情“规则版本信息” | P1 |
| RuleView `ruleEvidence.listType/decisionSemantic/matchKey/source` | Y（JSON 原文） | 规则详情 LIST 专用结构卡片 | P0 |
| Audit item `jobId/taskId/findingId/ruleEvidence/locator` | N（无 UI） | 新审计页列表+抽屉详情 | P2 |

---

## 5. 下一步 UI 调整建议（最多 8 条）

## P0（仅前端可完成，不改后端）

1. **审读详情增加 `decisionSummary` 可视化卡片**：直接消费 `getMachineReviewFindingDetail` 返回字段，展示 `decision/reason/evidence`。
   - 参考：`review-new/services/findingDetail.ts`、`getMachineReviewFindingDetail.js`。
2. **审读 Explain 改为 hit-first 展示**：优先展示 `normalizationJson.hit.match + hit.ruleEvidence`，无 hit 时才回退顶层字段。
   - 参考：`NewReviewPage.tsx` 当前 Explain 逻辑。
3. **finding 行/详情增加 rule 跳转**：有 `ruleId` 时跳转 `/app/admin/sensitive/rules/:ruleId`。
   - 参考：`router.tsx` 已有规则详情路由。
4. **规则详情 LIST 结构化展示**：把 JSON 平铺成字段区（`listType/decisionSemantic/matchKey/source`），减少纯 JSON 阅读负担。
   - 参考：`RuleDetailPage.tsx`。
5. **规则详情增加“去清单管理”快捷入口（条件展示）**：LIST 类型可跳转 `/app/admin/sensitive/lists/groups`。
   - 参考：`RuleDetailPage.tsx` + `SensitiveListGroupsPage.tsx`。

## P1（需后端补小字段/小接口）

6. **规则详情补“可追溯的来源标识”字段**：例如 list 规则补 `groupName/groupId` 的稳定展示字段（当前仅在 summary/JSON 中间接可见）。
   - 参考：`listMachineReviewRules.js` 的 `createListRule`。
7. **审读列表接口可选返回轻量 decisionSummary**：减少每条 finding 再查 detail 的网络成本。
   - 参考：`listMachineReviewFindings.js` 目前不返回 decisionSummary。

## P2（较大产品迭代）

8. **建设独立“审计查询 UI”页面**：接入 `queryMachineReviewFindingsAudit`（需补 route），支持按 `rulesetHash/ruleTrack/ruleType/listType/decision/effectiveAt` 过滤、导出、跳转到 finding/rule/list。
   - 参考：`queryMachineReviewFindingsAudit.js`。

---

## 6. 结论

- 当前 UI 在“元素维护、清单维护、规则只读库（MVP）、发布冲突展示”方面已具备可用闭环。
- 主要对齐差异集中在“审读解释层字段消费不足（尤其 hit.ruleEvidence/decisionSummary）”与“审计能力无 UI”。
- 建议先执行 P0（纯前端）以快速提升解释一致性与可追溯体验，再推进 P1/P2。
